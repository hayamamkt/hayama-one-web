/** 一級畫質：跟原本的畫面比，省掉哪些 */
export interface QualityLevel {
  /** 畫面解析度乘多少 */
  scale: number;
  /** 草皮最多疊幾層 */
  shells: number;
  /** 草葉留下幾成 */
  blades: number;
  /** 陰影重畫的間隔再乘幾倍 */
  shadowGap: number;
  /** 陰影貼圖一邊多少像素 */
  shadowSize: number;
}

/** 第 0 級就是原本的畫面；跑不動才一級一級往下。草皮最少 4 層：3 層會露出草根，整片草變暗 */
export const QUALITY_LEVELS: readonly QualityLevel[] = [
  { scale: 1, shells: Infinity, blades: 1, shadowGap: 1, shadowSize: 2048 },
  { scale: 0.8, shells: 4, blades: 0.7, shadowGap: 2, shadowSize: 2048 },
  { scale: 0.65, shells: 4, blades: 0.45, shadowGap: 3, shadowSize: 1024 },
  { scale: 0.5, shells: 4, blades: 0.25, shadowGap: 4, shadowSize: 1024 },
];
const LOWEST = QUALITY_LEVELS.length - 1;

/** 平均一格超過這麼久（毫秒）算跑不動：每秒不到 25 格。iPhone 低耗電模式固定每秒 30 格（33 毫秒），不能算 */
const SLOW = 40;
/** 慢到這樣（每秒不到 10 格）就一次降兩級 */
const VERY_SLOW = 100;
/** 剛開始畫（還在載東西、傳貼圖）、剛換一級，先等這麼久再量（毫秒） */
const WARMUP = 3000;
const SETTLE = 1000;
/** 量多久、至少幾格才下判斷 */
const WINDOW = 2000;
const MIN_FRAMES = 10;
/** 最慢的這幾成不算：載入新東西、切換分頁頓那一下不是裝置跑不動 */
const HICCUPS = 0.2;

/** 這次逛網站記住降到哪一級（關掉分頁就忘記），從首頁換到騎車頁不用重頭再卡一次 */
const STORE_KEY = 'hayama.quality';

/**
 * 看裝置跑不跑得動，自動降畫質。
 *
 * 不猜機型：量真的每秒畫幾格，連續兩秒太慢就降一級，只降不升（忽高忽低比一直低更明顯）。
 * 網址加 `?quality=0`～`3` 可以固定在某一級，不會自動降，用來看每一級長什麼樣子
 */
export class Quality {
  private current: number;
  private readonly fixed: boolean;
  private last = -1;
  private waitUntil = -1;
  private spans: number[] = [];
  private total = 0;

  constructor(search = globalThis.location?.search ?? '') {
    const asked = new URLSearchParams(search).get('quality');
    this.fixed = asked !== null && /^\d$/.test(asked);
    this.current = this.fixed ? clamp(Number(asked)) : remembered();
  }

  get index(): number {
    return this.current;
  }

  get level(): QualityLevel {
    return QUALITY_LEVELS[this.current];
  }

  /** 停下來又重新開始畫：中間的空檔不能算，重新量 */
  restart(): void {
    this.last = -1;
    this.waitUntil = -1;
    this.clear();
  }

  /** 每一格呼叫一次（time 是 requestAnimationFrame 給的毫秒）。剛降了一級回傳 true */
  frame(time: number): boolean {
    if (this.fixed || this.current === LOWEST) return false;
    if (this.last < 0) this.waitUntil = time + WARMUP;
    const span = time - this.last;
    this.last = time;
    if (time < this.waitUntil || span <= 0) return false;
    this.spans.push(span);
    this.total += span;
    if (this.total < WINDOW || this.spans.length < MIN_FRAMES) return false;

    const typical = trimmedMean(this.spans);
    this.clear();
    if (typical <= SLOW) return false;
    this.current = clamp(this.current + (typical > VERY_SLOW ? 2 : 1));
    this.waitUntil = time + SETTLE;
    remember(this.current);
    return true;
  }

  private clear(): void {
    this.spans = [];
    this.total = 0;
  }
}

const clamp = (n: number) => Math.min(LOWEST, Math.max(0, n));

/** 去掉最慢的幾成之後的平均 */
function trimmedMean(spans: number[]): number {
  const kept = [...spans].sort((a, b) => a - b).slice(0, Math.ceil(spans.length * (1 - HICCUPS)));
  return kept.reduce((sum, s) => sum + s, 0) / kept.length;
}

// 無痕模式或擋掉儲存空間時會丟例外：記不住就算了，下一頁重新量
function remembered(): number {
  try {
    return clamp(Number(sessionStorage.getItem(STORE_KEY)) || 0);
  } catch {
    return 0;
  }
}

function remember(level: number): void {
  try {
    sessionStorage.setItem(STORE_KEY, String(level));
  } catch {
    /* 記不住就算了 */
  }
}
