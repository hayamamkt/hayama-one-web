import { Injectable, signal } from '@angular/core';
import { CHARMS_PER_PLATE } from './charms';
import { isFineInitials } from './initials';
import { FRAME_COLORS, type Outfit, parseOutfit } from './outfit';
import type { RideIsland } from './ride';
import { ITEMS, PARTS } from './rider-kit';

/**
 * 訪客：別人掛在碼頭的秒數牌、騎過的身影，放在 Firestore（規則和格式見 tools/firestore/）。
 * 直接叫 Firebase 的 REST API，不裝 SDK（只用到存一筆、刪一筆、拿幾筆，SDK 比整個騎車頁還大）。
 *
 * - 看：不用登入。資料庫連不上、免費額度用完都只是看不到別人，島照常玩，所以全部回傳空的、不丟錯誤
 * - 留：訪客自己按了同意才會匿名登入（沒有名字、沒有信箱），只能改自己的那一筆
 * - 清掉瀏覽紀錄、換手機就是新的訪客，舊的牌子改不到
 */
export interface Plate {
  /** 3 個英數字 */
  initials: string;
  /** 吃完全部星星幾秒 */
  seconds: number;
  /** 掛著的吊飾（最多 3 個） */
  charms: readonly string[];
}

export interface Ghost {
  route: string;
  outfit: Outfit;
}

/** 一次掛幾塊牌子、出現幾個身影 */
export const RACK_SIZE = 12;
const GHOSTS = 3;
/** 資料庫收的秒數範圍（跟規則一樣，單位 0.1 秒） */
const TIME_MIN = 400;
const TIME_MAX = 36000;
/** 比這個秒數還快就是假的（繞完全島的路，衝到最快也要 45 秒） */
export const FASTEST = TIME_MIN / 10;

/** Firebase 網頁設定本來就是公開的（hayama.one/__/firebase/init.json），擋人的是資料庫規則 */
const PROJECT = 'hayama-one-alt';
const KEY = 'AIzaSyAsWInVwR2eALZEbx0tvij8uv9hF339rvw';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1';
/** 正式網站；其他地方（預覽、自己的電腦）的資料放在 <島>-test，不會混進正式的島 */
const LIVE = ['hayama.one', 'www.hayama.one', `${PROJECT}.web.app`, `${PROJECT}.firebaseapp.com`];

const ACCOUNT_KEY = 'hayama.visitor';
const MINE_KEY = 'hayama.visitor.plate';
/** 兩次存檔隔幾毫秒（規則是 3 秒） */
const SAVE_GAP = 3300;

type Kind = 'plates' | 'rides';
type Value =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | {
      arrayValue: { values?: Value[] };
    };
type Fields = Record<string, Value>;
interface Account {
  uid: string;
  refresh: string;
}

@Injectable({ providedIn: 'root' })
export class Visitors {
  /** 我掛在每座島上的牌子（瀏覽器記得，不用上網查） */
  readonly mine = signal<Partial<Record<RideIsland, Plate>>>(readMine());

  private token: { value: string; until: number } | null = null;
  private lastSave = 0;
  private readonly racks = new Map<RideIsland, Promise<Plate[]>>();

  /** 吊飾架上的牌子：自己的在最前面，再來是最新的，最後幾塊隨機；這次開網頁只查一次 */
  async rack(island: RideIsland): Promise<Plate[]> {
    let others = this.racks.get(island);
    if (!others) this.racks.set(island, (others = this.loadRack(island)));
    const mine = this.mine()[island];
    return [...(mine ? [mine] : []), ...(await others)].slice(0, RACK_SIZE);
  }

  /** 別人騎過的身影：最近的一個，加上隨機的 */
  async ghosts(island: RideIsland): Promise<Ghost[]> {
    const [fresh, random] = await Promise.all([
      this.query(island, 'rides', { newest: 2 }),
      this.query(island, 'rides', { random: GHOSTS }),
    ]);
    return this.merge([...fresh.slice(0, 2), ...random, ...fresh])
      .slice(0, GHOSTS)
      .flatMap((d) => {
        const route = text(d.fields['route']);
        const outfit = decodeOutfit(text(d.fields['outfit']));
        return route && outfit ? [{ route, outfit }] : [];
      });
  }

  /** 掛上（或換掉）自己的牌子 */
  async savePlate(island: RideIsland, plate: Plate): Promise<void> {
    const time = Math.round(plate.seconds * 10);
    if (!isFineInitials(plate.initials) || time < TIME_MIN || time > TIME_MAX)
      throw new Error('這塊牌子掛不上去');
    await this.save(island, 'plates', {
      initials: { stringValue: plate.initials },
      time: { integerValue: String(time) },
      charms: {
        arrayValue: {
          values: plate.charms.slice(0, CHARMS_PER_PLATE).map((c) => ({ stringValue: c })),
        },
      },
    });
    this.keepMine(island, { ...plate, seconds: time / 10 });
  }

  saveGhost(island: RideIsland, ghost: Ghost): Promise<void> {
    return this.save(island, 'rides', {
      route: { stringValue: ghost.route },
      outfit: { stringValue: encodeOutfit(ghost.outfit) },
    });
  }

  /** 收回自己留下的東西 */
  async takeBack(island: RideIsland, kind: Kind): Promise<void> {
    const account = readAccount();
    if (!account) return;
    await this.commit([{ delete: this.path(island, kind, account.uid) }]);
    if (kind === 'plates') this.keepMine(island, null);
  }

  // ---------------------------------------------------------------- 看

  private async loadRack(island: RideIsland): Promise<Plate[]> {
    const [fresh, random] = await Promise.all([
      this.query(island, 'plates', { newest: 9 }),
      this.query(island, 'plates', { random: 4 }),
    ]);
    return this.merge([...fresh, ...random]).flatMap((d) => {
      const plate = readPlate(d.fields);
      return plate ? [plate] : [];
    });
  }

  /** 去掉重複的和自己的 */
  private merge(docs: Doc[]): Doc[] {
    const me = readAccount()?.uid;
    const seen = new Map(docs.map((d) => [d.name, d]));
    return [...seen.values()].filter((d) => !me || !d.name.endsWith(`/${me}`));
  }

  private async query(
    island: RideIsland,
    kind: Kind,
    how: { newest: number } | { random: number },
  ): Promise<Doc[]> {
    const newest = 'newest' in how;
    const by = { fieldPath: newest ? 'at' : 'dice' };
    const structuredQuery = {
      from: [{ collectionId: kind }],
      orderBy: [{ field: by, direction: newest ? 'DESCENDING' : 'ASCENDING' }],
      limit: newest ? how.newest : how.random,
      ...(newest
        ? {}
        : {
            where: {
              fieldFilter: {
                field: by,
                op: 'GREATER_THAN_OR_EQUAL',
                value: { doubleValue: Math.random() },
              },
            },
          }),
    };
    try {
      const rows = await post<{ document?: Doc }[]>(`${API}/${this.home(island)}:runQuery`, {
        structuredQuery,
      });
      return rows.flatMap((r) => (r.document ? [r.document] : []));
    } catch (err) {
      console.warn('看不到別的訪客', err);
      return [];
    }
  }

  // ---------------------------------------------------------------- 留

  private async save(island: RideIsland, kind: Kind, fields: Fields): Promise<void> {
    const { uid } = readAccount() ?? (await this.signUp());
    const wait = this.lastSave + SAVE_GAP - Date.now();
    if (wait > 0) await new Promise((done) => setTimeout(done, wait));
    await this.commit([
      {
        update: {
          name: this.path(island, kind, uid),
          fields: { ...fields, dice: { doubleValue: Math.random() } },
        },
        updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      },
    ]);
    this.lastSave = Date.now();
  }

  private async commit(writes: unknown[]): Promise<void> {
    await post(`${API}/${DOCS}:commit`, { writes }, await this.idToken());
  }

  /** 匿名登入：Firebase 發一個代號，記在瀏覽器裡 */
  private async signUp(): Promise<Account> {
    const r = await post<{ localId: string; idToken: string; refreshToken: string }>(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`,
      { returnSecureToken: true },
    );
    this.token = { value: r.idToken, until: Date.now() + 50 * 60_000 };
    const account = { uid: r.localId, refresh: r.refreshToken };
    write(ACCOUNT_KEY, account);
    return account;
  }

  private async idToken(): Promise<string> {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    const account = readAccount();
    if (!account) throw new Error('還沒登入');
    const r = await post<{ id_token: string; refresh_token: string }>(
      `https://securetoken.googleapis.com/v1/token?key=${KEY}`,
      { grant_type: 'refresh_token', refresh_token: account.refresh },
    );
    write(ACCOUNT_KEY, { uid: account.uid, refresh: r.refresh_token });
    this.token = { value: r.id_token, until: Date.now() + 50 * 60_000 };
    return this.token.value;
  }

  private home(island: RideIsland): string {
    return `${DOCS}/islands/${LIVE.includes(location.hostname) ? island : `${island}-test`}`;
  }

  private path(island: RideIsland, kind: Kind, uid: string): string {
    return `${this.home(island)}/${kind}/${uid}`;
  }

  private keepMine(island: RideIsland, plate: Plate | null): void {
    const { [island]: _, ...rest } = this.mine();
    this.mine.set(plate ? { ...rest, [island]: plate } : rest);
    write(MINE_KEY, this.mine());
  }
}

interface Doc {
  name: string;
  fields: Fields;
}

async function post<T>(url: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return res.json() as Promise<T>;
}

const text = (v: Value | undefined): string => (v && 'stringValue' in v ? v.stringValue : '');

/** 資料庫的一筆 → 牌子；格式怪怪的就不掛 */
export function readPlate(f: Fields): Plate | null {
  const initials = text(f['initials']);
  const time = f['time'] && 'integerValue' in f['time'] ? Number(f['time'].integerValue) : 0;
  const list = f['charms'] && 'arrayValue' in f['charms'] ? f['charms'].arrayValue.values : [];
  if (!isFineInitials(initials) || time < TIME_MIN || time > TIME_MAX) return null;
  return {
    initials,
    seconds: time / 10,
    charms: (list ?? []).map(text).filter(Boolean).slice(0, CHARMS_PER_PLATE),
  };
}

/** 最早那一版就有的部位：這幾個後面接車架、籃子，之後加的部位再接在籃子後面 */
const FIRST_PARTS = 14;

/**
 * 穿搭寫成一串號碼：誰.前 14 個部位.車架第幾色.有沒有籃子.後來加的部位。
 * 資料庫規則最多收 24 組、每組三位數（tools/firestore/firestore.rules），已經用滿 24 組，再加部位要先改規則、請葉山到後台重新發布
 */
export function encodeOutfit(o: Outfit): string {
  const n = PARTS.map((p) => o.pick[p]);
  const frame = Math.max(0, FRAME_COLORS.indexOf(o.frame));
  return [
    o.rider,
    ...n.slice(0, FIRST_PARTS),
    frame,
    o.basket ? 1 : 0,
    ...n.slice(FIRST_PARTS),
  ].join('.');
}

/** 讀回來；舊的比較短，缺的部位用那個人的預設值（parseOutfit 補） */
export function decodeOutfit(s: string): Outfit | null {
  const [rider, ...rest] = s.split('.');
  const n = rest.map(Number);
  if (n.length < FIRST_PARTS + 2 || n.some((v) => !Number.isInteger(v))) return null;
  const [frame, basket] = n.splice(FIRST_PARTS, 2);
  const pick = Object.fromEntries(
    PARTS.slice(0, n.length).map((p, i) => [p, Math.min(n[i]!, ITEMS[p].length - 1)]),
  );
  return parseOutfit({ rider, pick, frame: FRAME_COLORS[frame!], basket: basket === 1 });
}

function readAccount(): Account | null {
  const a = read(ACCOUNT_KEY) as Partial<Account> | null;
  return a && typeof a.uid === 'string' && typeof a.refresh === 'string' ? (a as Account) : null;
}

function readMine(): Partial<Record<RideIsland, Plate>> {
  const data = read(MINE_KEY);
  if (!data || typeof data !== 'object') return {};
  return Object.fromEntries(
    Object.entries(data as Record<string, Partial<Plate> | null>).filter(
      ([, p]) =>
        isFineInitials(p?.initials) && typeof p?.seconds === 'number' && Array.isArray(p.charms),
    ),
  );
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存不了就算了：這次頁面上還是有
  }
}
