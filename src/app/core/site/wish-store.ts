import { bandOf, WISHES, type Wish } from './wishes';

/**
 * 許願的紀錄：存在訪客自己的瀏覽器（localStorage），不上傳、不留言。
 * 一天只能許一次（照訪客本地的日期）；抽過的籤收進籤簿；丟到 20 那天廣場閃閃發光，隔天就沒了。
 */
export interface WishState {
  /** 最近一次許願的日期（YYYY-MM-DD），和那次許的願、點數 */
  day: string | null;
  wishId: string | null;
  roll: number | null;
  /** 丟到 20 的那一天（只有當天閃閃發光） */
  sparkleDay: string | null;
  /** 願望 → 抽到過的籤（第幾段，0～5） */
  book: Record<string, number[]>;
  /** 一共丟過幾顆骰子（摳摳的帳本） */
  dice: number;
}

const KEY = 'hayama.wish.v1';

export const emptyState = (): WishState => ({
  day: null,
  wishId: null,
  roll: null,
  sparkleDay: null,
  book: {},
  dice: 0,
});

/** 今天的日期（訪客本地時間） */
export function today(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** 偽亂數：同一個種子永遠同一串 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 這一天端出來的 6 個願望：照日期洗牌，同一天每個人看到一樣的 */
export function dailyWishes(day: string, count = 6): Wish[] {
  let seed = 2166136261;
  for (const ch of day) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const rand = mulberry32(seed);
  const pool = [...WISHES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, count);
}

export function loadState(storage: Pick<Storage, 'getItem'> | null = browserStorage()): WishState {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return emptyState();
    const s = JSON.parse(raw) as Partial<WishState>;
    const state = {
      ...emptyState(),
      ...s,
      book: s.book && typeof s.book === 'object' ? s.book : {},
    };
    // 以前沒有記帳：至少丟過籤簿裡那麼多次
    if (!Number.isInteger(s.dice)) state.dice = collected(state);
    return state;
  } catch {
    return emptyState();
  }
}

export function saveState(
  state: WishState,
  storage: Pick<Storage, 'setItem'> | null = browserStorage(),
): void {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
  } catch {
    // 無痕模式、空間滿了：這次就不記
  }
}

function browserStorage(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

/** 今天許過願了嗎 */
export const drewToday = (state: WishState, day: string): boolean =>
  state.day === day && !!state.wishId;

/** 今天廣場閃閃發光嗎（今天丟到過 20） */
export const sparkling = (state: WishState, day: string): boolean => state.sparkleDay === day;

/** 許了願：記下今天的願望和點數，籤收進籤簿；丟到 20 就讓今天閃閃發光 */
export function recordWish(state: WishState, day: string, wishId: string, roll: number): WishState {
  const band = bandOf(roll);
  const had = state.book[wishId] ?? [];
  return {
    ...state,
    day,
    wishId,
    roll,
    sparkleDay: roll === 20 ? day : state.sparkleDay,
    dice: state.dice + 1,
    book: {
      ...state.book,
      [wishId]: had.includes(band) ? had : [...had, band].sort((a, b) => a - b),
    },
  };
}

/** 籤簿收了幾張（最多 120） */
export const collected = (state: WishState): number =>
  WISHES.reduce((n, w) => n + (state.book[w.id]?.length ?? 0), 0);

/** 丟一顆 D20 */
export const rollD20 = (random: () => number = Math.random): number =>
  1 + Math.floor(random() * 20);
