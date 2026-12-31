import { computed, Injectable, signal } from '@angular/core';
import { isLive } from './live';

/**
 * 部屋的信箱：怪物寫來的信、訪客寫給島主的信。
 *
 * - 怪物的信每三天換一封，照台北的日期，每個人看到的都一樣；看過的留在信箱裡
 * - 在島上做了某些事，隔天會收到專屬的信，一天最多一封，只記在訪客自己的瀏覽器
 * - 訪客一天可以寄一封給島主，只能填名字，其他從定型文裡選。存在 Firestore，只有島主讀得到，
 *   格式見 tools/firestore/firestore.rules。寄出後噗溜會回一封濕掉的信
 *
 * 首頁一開始就要知道有沒有信，所以這裡只記 id；信的內容在 letters.ts，打開信箱才載
 */

/** 信箱掛出來了沒。還沒的話整個看不到，預覽網址加 ?mailbox 可以先試（正式網站不理它） */
export const MAILBOX_OPEN: boolean = false;
/** ?mailbox 試用，寄的信只存在這個瀏覽器；?mailbox=all 一次收到所有的信，校稿用 */
export const MAILBOX_PARAM = 'mailbox';

/** 怪物寫的信，照寄來的順序；新的往後加，內容寫在 letters.ts */
// prettier-ignore
export const POSTED = [
  'rock-1', 'mimic-1', 'treant-1', 'dragon-1', 'koko-1', 'king-1', 'crab-1',
  'slime-1', 'rock-2', 'mimic-2', 'treant-2', 'dragon-2', 'crab-2', 'king-2',
  'rock-3', 'koko-2', 'mimic-3', 'dragon-3', 'treant-3', 'crab-3',
] as const;
/** 噗溜的回信 */
export const REPLY = 'reply';

/** 訪客在島上做的事，隔天會收到信的 */
export const DEEDS = [
  'rock', // 拍到石頭怪
  'treant', // 拍到小樹精
  'mimic', // 拍到寶箱怪
  'lost', // 拍到龍的魚跑了
  'flight', // 跟著龍飛
  'crab', // 坐上小螃蟹
  'king', // 拍到大噗溜王
  'charm', // 換到第一個吊飾
] as const;
export type Deed = (typeof DEEDS)[number];

/** 訪客的信有三個空格，從定型文裡選 */
export const BLANKS = ['where', 'saw', 'felt'] as const;
export type Blank = (typeof BLANKS)[number];

const DAY = 24 * 60 * 60 * 1000;
/** 第一封信寄到的那天（台北時間） */
export const FIRST_LETTER = Date.parse('2026-12-30T00:00:00+08:00');
/** 幾天換一封 */
export const EVERY = 3;
/** 名字最多幾個字（規則也擋） */
export const NAME_MAX = 12;

/** 第幾天：台北時間的日期換成一個數字，資料庫規則的 mailDay 算法一樣 */
export const mailDay = (now: number): number => Math.floor((now + 8 * 60 * 60 * 1000) / DAY);
const FIRST_DAY = mailDay(FIRST_LETTER);

/** 訪客寫的一封：名字，和三段定型文的號碼 */
export type Note = Readonly<Record<Blank, number>> & { readonly name: string };
/** 島主收到的一封 */
export interface SentNote extends Note {
  readonly id: string;
  /** 寄到的時間（毫秒） */
  readonly at: number;
}

export interface MailState {
  /** 做過的事 → 第一次是哪一天 */
  readonly deeds: Partial<Readonly<Record<Deed, number>>>;
  /** 拆過的信 */
  readonly read: readonly string[];
  /** 最近寄的那封 */
  readonly sent: (Note & { readonly day: number }) | null;
}

/** 信箱裡的一封；key 是記「拆過了沒」用的 */
export interface Mail {
  readonly key: string;
  /** 哪一封（letters.ts 的 letterById） */
  readonly id: string;
  /** 哪一天寄到 */
  readonly day: number;
  readonly unread: boolean;
}

/** 照片的入鏡清單有這個，就算做了那件事 */
const PHOTO_DEEDS: Readonly<Record<string, Deed>> = {
  rock_monster: 'rock',
  treant: 'treant',
  mimic: 'mimic',
  dragon_lost: 'lost',
  slime_king: 'king',
};

const KEY = 'hayama.mailbox.v1';
const DEMO_KEY = 'hayama.mailbox.demo';
const EMPTY: MailState = { deeds: {}, read: [], sent: null };

/** 這一天的信是第幾封，和它寄到的那天 */
export function letterOf(day: number): { index: number; day: number } {
  const turn = Math.floor((day - FIRST_DAY) / EVERY);
  const n = POSTED.length;
  return { index: ((turn % n) + n) % n, day: FIRST_DAY + turn * EVERY };
}

/** 專屬的信哪天寄到：做完的隔天，一天最多一封，後面的往後排 */
export function deliveries(deeds: MailState['deeds']): { deed: Deed; day: number }[] {
  let last = -Infinity;
  return DEEDS.filter((d) => deeds[d] !== undefined)
    .sort((a, b) => deeds[a]! - deeds[b]!)
    .map((deed) => ({ deed, day: (last = Math.max(deeds[deed]! + 1, last + 1)) }));
}

const deedLetter = (deed: Deed): string => `deed-${deed}`;

/** 這一天信箱裡有哪些信：沒拆的在前面，再來照寄到的時間，新的在上面 */
export function mailOn(day: number, { deeds, read, sent }: MailState): Mail[] {
  const mail = (key: string, id: string, on: number): Mail => ({
    key,
    id,
    day: on,
    unread: !read.includes(key),
  });
  const now = letterOf(day);
  const posted = POSTED.map((id, i) => {
    // 往回數，這一封最近一次是哪天寄的
    const turns = (now.index - i + POSTED.length) % POSTED.length;
    return mail(id, id, now.day - turns * EVERY);
  }).filter((m) => m.day === now.day || !m.unread);
  const mine = deliveries(deeds)
    .filter((d) => d.day <= day)
    .map((d) => mail(deedLetter(d.deed), deedLetter(d.deed), d.day));
  const reply = sent ? [mail(`${REPLY}-${sent.day}`, REPLY, sent.day)] : [];
  return [...reply, ...mine, ...posted].sort(
    (a, b) => Number(b.unread) - Number(a.unread) || b.day - a.day,
  );
}

/** 名字收乾淨：控制字元、尖括號拿掉（規則不收），前後的空白去掉，太長就截斷 */
export const tidyName = (name: string): string =>
  // eslint-disable-next-line no-control-regex
  [...name.replace(/[\u0000-\u001f\u007f<>]/g, '').trim()].slice(0, NAME_MAX).join('').trim();

@Injectable({ providedIn: 'root' })
export class Mailbox {
  private readonly state = signal<MailState>(EMPTY);
  private readonly day = signal(0);
  private readonly everything = signal(false);

  /** 信箱掛出來了 */
  readonly on = signal(false);
  /** 預覽試用：寄的信只存在這個瀏覽器 */
  readonly demo = signal(false);
  readonly mail = computed<readonly Mail[]>(() =>
    this.on() ? (this.everything() ? this.all() : mailOn(this.day(), this.state())) : [],
  );
  readonly unread = computed(() => this.mail().filter((m) => m.unread).length);
  /** 今天寄過了，明天才能再寄 */
  readonly sentToday = computed(() => this.state().sent?.day === this.day());
  /** 上次寄信用的名字 */
  readonly name = computed(() => this.state().sent?.name ?? '');

  /** 看看信箱（頁面在瀏覽器畫好之後呼叫，叫幾次都沒關係）；asked 是網址的 ?mailbox= */
  open(asked: string | null): void {
    if (asked !== null && !isLive()) this.demo.set(true);
    if (!MAILBOX_OPEN && !this.demo()) return;
    if (asked === 'all') this.everything.set(true);
    this.state.set(this.load());
    this.day.set(mailDay(Date.now()));
    this.on.set(true);
  }

  /** 做了一件會收到信的事；只記第一次 */
  did(deed: Deed): void {
    if (!this.on() || this.load().deeds[deed] !== undefined) return;
    this.change((s) => ({ ...s, deeds: { ...s.deeds, [deed]: mailDay(Date.now()) } }));
  }

  /** 拍了一張照片：裡面有誰 */
  shot(cast: readonly { id: string }[]): void {
    for (const [id, deed] of Object.entries(PHOTO_DEEDS))
      if (cast.some((c) => c.id === id)) this.did(deed);
  }

  markRead(key: string): void {
    this.change((s) => (s.read.includes(key) ? s : { ...s, read: [...s.read, key] }));
  }

  /** 今天的信寄出去了：噗溜的回信跟著到 */
  sent(note: Note): void {
    const day = mailDay(Date.now());
    this.change((s) => ({ ...s, sent: { ...note, day } }));
    this.day.set(day);
  }

  /** 校稿用：全部的信都收到了 */
  private all(): Mail[] {
    const read = this.state().read;
    return [REPLY, ...DEEDS.map(deedLetter), ...POSTED].map((id) => ({
      key: id,
      id,
      day: this.day(),
      unread: !read.includes(id),
    }));
  }

  /** 改之前先讀一次：別的分頁可能剛改過 */
  private change(next: (s: MailState) => MailState): void {
    this.state.set(next(this.load()));
    try {
      localStorage.setItem(this.key(), JSON.stringify(this.state()));
    } catch {
      // 存不了就算了，這次頁面上還是有
    }
  }

  private load(): MailState {
    try {
      const text = localStorage.getItem(this.key());
      return text === null ? this.state() : parseMail(JSON.parse(text));
    } catch {
      return this.state();
    }
  }

  private key(): string {
    return this.demo() ? DEMO_KEY : KEY;
  }
}

/** 瀏覽器裡存的 → 信箱的紀錄；看不懂的丟掉 */
export function parseMail(data: unknown): MailState {
  const s = (data ?? {}) as { deeds?: Record<string, unknown>; read?: unknown; sent?: unknown };
  const sent = s.sent as MailState['sent'] | undefined;
  return {
    deeds: Object.fromEntries(
      DEEDS.filter((d) => Number.isInteger(s.deeds?.[d])).map((d) => [d, s.deeds![d] as number]),
    ),
    read: Array.isArray(s.read) ? s.read.filter((k): k is string => typeof k === 'string') : [],
    sent:
      sent &&
      typeof sent.name === 'string' &&
      Number.isInteger(sent.day) &&
      BLANKS.every((b) => Number.isInteger(sent[b]))
        ? sent
        : null,
  };
}

/** 預覽試用時寄的那封，給島主的信件桌看 */
export function demoNote(): SentNote | null {
  try {
    const { sent } = parseMail(JSON.parse(localStorage.getItem(DEMO_KEY) ?? 'null'));
    return sent && { ...sent, id: 'me', at: Date.now() };
  } catch {
    return null;
  }
}
