import { Injectable, signal } from '@angular/core';
import { CHARMS_PER_PLATE } from './charms';
import { isFineInitials } from './initials';
import type { Note, SentNote } from './mailbox';
import { FRAME_COLORS, type Outfit, parseOutfit } from './outfit';
import { isLive, PROJECT } from './live';
import { HOME_ISLAND, type RideIsland } from './ride';
import { type DataRequest, REQUEST_KINDS, type SentRequest } from './requests';
import { ITEMS, PARTS } from './rider-kit';

/**
 * 訪客：別人掛在碼頭的秒數牌、騎過的身影，放在 Firestore（規則和格式見 tools/firestore/）。
 * 直接叫 Firebase 的 REST API，不裝 SDK（只用到存一筆、刪一筆、拿幾筆，SDK 比整個騎車頁還大）。
 *
 * - 看：不用登入。資料庫連不上、免費額度用完都只是看不到別人，島照常玩，所以全部回傳空的、不丟錯誤
 * - 留：訪客自己按了同意才會匿名登入（沒有名字、沒有信箱），只能改自己的那一筆
 * - 清掉瀏覽紀錄、換手機就是新的訪客，舊的牌子改不到；島民證綁了 Google 的才找得回來（resident.ts）
 */
export interface Plate {
  /** 3 個英數字 */
  initials: string;
  /** 吃完全部星星幾秒 */
  seconds: number;
  /** 掛著的吊飾（最多 3 個） */
  charms: readonly string[];
}

/** 島主找到的牌子 */
export interface FoundPlate extends Plate {
  readonly uid: string;
  readonly at: number;
}

export interface Ghost {
  route: string;
  outfit: Outfit;
}

/** 一次掛幾塊牌子、出現幾個身影 */
export const RACK_SIZE = 12;
const GHOSTS = 3;
/** 資料庫一次最多給幾筆（規則寫的） */
const PAGE = 12;
/** 資料庫收的秒數範圍（跟規則一樣，單位 0.1 秒） */
const TIME_MIN = 400;
const TIME_MAX = 36000;
/** 比這個秒數還快就是假的（繞完全島的路，衝到最快也要 45 秒） */
export const FASTEST = TIME_MIN / 10;

/** Firebase 網頁設定本來就是公開的（hayama.one/__/firebase/init.json），擋人的是資料庫規則 */
const KEY = 'AIzaSyAsWInVwR2eALZEbx0tvij8uv9hF339rvw';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1';
const ACCOUNTS = 'https://identitytoolkit.googleapis.com/v1/accounts';
/** 資料庫開放哪幾座島（跟規則的 openPlace 一樣） */
const ISLANDS: readonly RideIsland[] = [HOME_ISLAND];

const ACCOUNT_KEY = 'hayama.visitor';
const MINE_KEY = 'hayama.visitor.plate';
/** 兩次存檔隔幾毫秒（規則是 3 秒） */
const SAVE_GAP = 3300;

type Kind = 'plates' | 'rides';
type Value =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { referenceValue: string }
  | {
      arrayValue: { values?: Value[] };
    };
export type Fields = Record<string, Value>;
interface Account {
  uid: string;
  refresh: string;
}
interface SignedIn {
  localId: string;
  idToken: string;
  refreshToken: string;
  isNewUser?: boolean;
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

  /** 這台瀏覽器的訪客代號；還沒留過東西是 null，make 是沒有就登入一個 */
  async me(make = false): Promise<string | null> {
    return (readAccount() ?? (make ? await this.signUp() : null))?.uid ?? null;
  }

  // ---------------------------------------------------------------- 部屋的信箱（mailbox.ts）

  /** 寄一封信給島主；day 是第幾天（mailDay），一人一天一封，寄出去就讀不到也改不了 */
  async sendNote(island: RideIsland, day: number, note: Note): Promise<void> {
    const { uid } = readAccount() ?? (await this.signUp());
    const number = (n: number): Value => ({ integerValue: String(n) });
    await this.write(`${this.home(island)}/letters/${uid}_${day}`, {
      name: { stringValue: note.name },
      where: number(note.where),
      saw: number(note.saw),
      felt: number(note.felt),
    });
  }

  /** 訪客寄來的信，新的在前面；只有島主看得到（規則擋著，不是島主會丟錯誤） */
  async notes(island: RideIsland): Promise<SentNote[]> {
    const docs = await this.readAll(this.home(island), 'letters', 'DESCENDING');
    return docs.map(({ name, fields }) => ({
      id: idOf(name),
      name: text(fields['name']),
      where: whole(fields['where']),
      saw: whole(fields['saw']),
      felt: whole(fields['felt']),
      at: Date.parse(when(fields['at'])),
    }));
  }

  /** 島主丟掉一封信 */
  dropNote(island: RideIsland, id: string): Promise<void> {
    return this.commit([{ delete: `${this.home(island)}/letters/${id}` }]);
  }

  // ---------------------------------------------------------------- 刪資料（requests.ts）

  /** 這台裝置留在島上的牌子和身影全部收回；沒留過東西就不做事 */
  async takeBackHere(): Promise<void> {
    if (!readAccount()) return;
    await this.takeBackAll();
    for (const island of ISLANDS) this.keepMine(island, null);
  }

  /** 送一份申請給島主；day 是第幾天（mailDay），一人一天一份 */
  async sendRequest(day: number, r: DataRequest): Promise<void> {
    const { uid } = readAccount() ?? (await this.signUp());
    await this.write(`${DOCS}/${requestBox()}/${uid}_${day}`, {
      kind: { stringValue: r.kind },
      initials: { stringValue: r.initials },
      note: { stringValue: r.note.trim() },
      contact: { stringValue: r.contact.trim() },
    });
  }

  /** 收到的申請，新的在前面；只有島主看得到 */
  async requests(): Promise<SentRequest[]> {
    const docs = await this.readAll(DOCS, requestBox(), 'DESCENDING');
    return docs.map(({ name, fields }) => ({
      id: idOf(name),
      kind: REQUEST_KINDS.find((k) => k === text(fields['kind'])) ?? 'other',
      initials: text(fields['initials']),
      note: text(fields['note']),
      contact: text(fields['contact']),
      at: Date.parse(when(fields['at'])),
    }));
  }

  /** 處理好了，申請也刪掉 */
  dropRequest(id: string): Promise<void> {
    return this.commit([{ delete: `${DOCS}/${requestBox()}/${id}` }]);
  }

  /** 用 3 個字元找牌子（島主幫人刪的時候用），最多 12 塊 */
  async platesNamed(island: RideIsland, initials: string): Promise<FoundPlate[]> {
    const rows = await post<{ document?: Doc }[]>(`${API}/${this.home(island)}:runQuery`, {
      structuredQuery: {
        from: [{ collectionId: 'plates' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'initials' },
            op: 'EQUAL',
            value: { stringValue: initials },
          },
        },
        limit: PAGE,
      },
    });
    return rows.flatMap(({ document: d }) => {
      const plate = d && readPlate(d.fields);
      return plate ? [{ ...plate, uid: idOf(d.name), at: Date.parse(when(d.fields['at'])) }] : [];
    });
  }

  /** 島主刪掉別人的牌子 */
  dropPlate(island: RideIsland, uid: string): Promise<void> {
    return this.commit([{ delete: this.path(island, 'plates', uid) }]);
  }

  /** 一次拿一頁，照時間拿到沒有為止 */
  private async readAll(
    parent: string,
    collectionId: string,
    direction: 'ASCENDING' | 'DESCENDING' = 'ASCENDING',
  ): Promise<Doc[]> {
    const token = await this.idToken();
    const all: Doc[] = [];
    let last: Doc | undefined;
    do {
      const rows = await post<{ document?: Doc }[]>(
        `${API}/${parent}:runQuery`,
        {
          structuredQuery: {
            from: [{ collectionId }],
            orderBy: [
              { field: { fieldPath: 'at' }, direction },
              { field: { fieldPath: '__name__' }, direction },
            ],
            limit: PAGE,
            ...(last && {
              startAt: {
                values: [last.fields['at'], { referenceValue: last.name }],
                before: false,
              },
            }),
          },
        },
        token,
      );
      const docs = rows.flatMap((r) => (r.document ? [r.document] : []));
      all.push(...docs);
      last = docs.length === PAGE ? docs.at(-1) : undefined;
    } while (last);
    return all;
  }

  /** 收回自己留下的東西 */
  async takeBack(island: RideIsland, kind: Kind): Promise<void> {
    const account = readAccount();
    if (!account) return;
    await this.commit([{ delete: this.path(island, kind, account.uid) }]);
    if (kind === 'plates') this.keepMine(island, null);
  }

  // ---------------------------------------------------------------- 島民證（resident.ts）

  /**
   * 用 Google 登入（credential 是 Google 按鈕給的憑證）。
   * - 這個 Google 帳號第一次來：綁在現在這位訪客身上，牌子、身影照舊
   * - 來過：換成原本那位訪客；這台裝置剛剛掛的先收回來，免得碼頭上有兩塊，比較快的那塊再掛回去
   */
  async signInWithGoogle(credential: string): Promise<void> {
    const before = readAccount();
    const linked = before && (await this.link(credential));
    if (linked) {
      this.enter(linked);
      return;
    }
    const r = await withGoogle(credential);
    const mine = this.mine();
    if (before && before.uid !== r.localId) {
      await this.takeBackAll().catch((err) => console.warn('舊的牌子收不回來', err));
    }
    this.enter(r);
    await this.recallPlates(mine);
  }

  /** 再登入一次，確認是同一個人；換了別的 Google 帳號就不算，現在這位照舊 */
  async confirmGoogle(credential: string): Promise<boolean> {
    const r = await withGoogle(credential);
    if (r.localId !== readAccount()?.uid) {
      // 按錯帳號，還順便幫它開了一個新的：刪掉，不留別人的資料
      if (r.isNewUser) await post(`${ACCOUNTS}:delete?key=${KEY}`, { idToken: r.idToken });
      return false;
    }
    this.enter(r);
    return true;
  }

  /** 綁在現在這位訪客身上；這個 Google 帳號已經是別的訪客，或現在這位過期了，就是 null */
  private async link(credential: string): Promise<SignedIn | null> {
    try {
      return await withGoogle(credential, await this.idToken());
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) return null;
      throw err;
    }
  }

  /** 找回掛過的牌子；local 是這台裝置剛剛的，比較快就更新上去 */
  private async recallPlates(local: Partial<Record<RideIsland, Plate>>): Promise<void> {
    const uid = readAccount()!.uid;
    for (const island of ISLANDS) {
      const doc = await this.read(this.path(island, 'plates', uid));
      const cloud = doc && readPlate(doc);
      this.keepMine(island, cloud);
      const here = local[island];
      if (here && (!cloud || here.seconds < cloud.seconds)) {
        await this.savePlate(island, { ...here, initials: cloud?.initials ?? here.initials });
      }
    }
  }

  /** 島民證的存檔（只有本人讀得到）；沒存過、帳號已經在別台裝置註銷了是 null */
  async readResident(): Promise<Fields | null> {
    try {
      return await this.read(this.residentPath());
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) return null;
      throw err;
    }
  }

  saveResident(fields: Fields): Promise<void> {
    return this.write(this.residentPath(), fields);
  }

  /** 這台裝置不記得我了，存檔留著 */
  signOut(): void {
    this.token = null;
    drop(ACCOUNT_KEY);
    drop(MINE_KEY);
    this.mine.set({});
  }

  /** 註銷：存檔、牌子、身影和登入的帳號全部刪掉（信寄出去就收不回來）。要剛登入過才刪得掉帳號（Firebase 的規定） */
  async erase(): Promise<void> {
    await this.commit([{ delete: this.residentPath() }]);
    await this.takeBackAll();
    await post(`${ACCOUNTS}:delete?key=${KEY}`, { idToken: await this.idToken() });
    this.signOut();
  }

  private takeBackAll(): Promise<void> {
    const uid = readAccount()!.uid;
    return this.commit(
      ISLANDS.flatMap((island) =>
        (['plates', 'rides'] as const).map((kind) => ({ delete: this.path(island, kind, uid) })),
      ),
    );
  }

  private residentPath(): string {
    return `${DOCS}/${isLive() ? 'residents' : 'residents-test'}/${readAccount()!.uid}`;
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
    await this.write(this.path(island, kind, uid), {
      ...fields,
      dice: { doubleValue: Math.random() }, // 會隨機抽
    });
    this.lastSave = Date.now();
  }

  /** 寫一筆，時間由資料庫蓋 */
  private write(name: string, fields: Fields): Promise<void> {
    return this.commit([
      {
        update: { name, fields },
        updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      },
    ]);
  }

  /** 讀一筆，沒有就是 null */
  private async read(name: string): Promise<Fields | null> {
    const [r] = await post<{ found?: Doc }[]>(
      `${API}/${DOCS}:batchGet`,
      { documents: [name] },
      await this.idToken(),
    );
    return r?.found?.fields ?? null;
  }

  private async commit(writes: unknown[]): Promise<void> {
    await post(`${API}/${DOCS}:commit`, { writes }, await this.idToken());
  }

  /** 匿名登入：Firebase 發一個代號，記在瀏覽器裡 */
  private async signUp(): Promise<Account> {
    return this.enter(
      await post<SignedIn>(`${ACCOUNTS}:signUp?key=${KEY}`, { returnSecureToken: true }),
    );
  }

  /** 登入好了：記住是誰 */
  private enter(r: SignedIn): Account {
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
    return `${DOCS}/islands/${isLive() ? island : `${island}-test`}`;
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

/** 刪資料的申請放哪裡 */
const requestBox = (): string => (isLive() ? 'requests' : 'requests-test');

/** 拿 Google 的憑證登入；給了 idToken 就綁在那位訪客身上 */
const withGoogle = (credential: string, idToken?: string): Promise<SignedIn> =>
  post<SignedIn>(`${ACCOUNTS}:signInWithIdp?key=${KEY}`, {
    postBody: new URLSearchParams({ id_token: credential, providerId: 'google.com' }).toString(),
    requestUri: location.origin,
    returnSecureToken: true,
    ...(idToken ? { idToken } : {}),
  });

/** 伺服器說不行；400 是這次的要求不對（例如這個 Google 帳號已經綁過了），不是網路的問題 */
class ApiError extends Error {
  constructor(
    host: string,
    readonly status: number,
  ) {
    super(`${host} ${status}`);
  }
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
  if (!res.ok) throw new ApiError(new URL(url).hostname, res.status);
  return res.json() as Promise<T>;
}

export const text = (v: Value | undefined): string =>
  v && 'stringValue' in v ? v.stringValue : '';

const whole = (v: Value | undefined): number =>
  v && 'integerValue' in v ? Number(v.integerValue) : -1;
const when = (v: Value | undefined): string => (v && 'timestampValue' in v ? v.timestampValue : '');
const idOf = (name: string): string => name.split('/').at(-1)!;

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

function drop(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 本來就存不了
  }
}
