/**
 * 塔底下的骨頭堆到第幾層：記在訪客自己的瀏覽器。訪客不在的時候龍照樣吃魚，所以下次來會比走的時候高。
 * 龍要好幾分鐘才丟一根，所以第一次來的人從差一根就滿開始，比較有機會看到清掉的那一刻
 */

/**
 * 哥布林和魚骨堆開放了沒。關著的時候兩樣都不上島，龍丟的骨頭掉下去就不見，照片書也不算進總數；
 * 公告（notices.ts 的 goblin-cleaner）跟著收起來，打開時把那則的日期改成當天
 */
export const GOBLIN_OPEN: boolean = true;

/** 堆到第幾層算滿 */
export const FULL = 5;
const FIRST = FULL - 1;
/** 訪客不在的時候，幾毫秒長一層（跟龍真的在丟差不多：從頭堆滿約 20 分鐘） */
const GROW = 4 * 60_000;
const KEY = 'hayama.bones.v1';

const valid = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= FULL;

/**
 * 現在堆到第幾層。網址加 ?bones=0～5 可以指定（5 是滿的，馬上有人來清），方便檢查
 */
export function loadBones(search = globalThis.location?.search ?? '', now = Date.now()): number {
  const asked = new URLSearchParams(search).get('bones');
  if (asked && valid(Number(asked))) return Number(asked);
  try {
    // 「層數@時間」；早期只存層數，當作很久以前的
    const [saved, at = 0] = (localStorage.getItem(KEY) ?? '').split('@');
    const away = Math.max(0, now - Number(at)) || 0;
    if (saved && valid(Number(saved)))
      return Math.min(FULL, Number(saved) + Math.floor(away / GROW));
  } catch {
    // 瀏覽器不給存就每次從頭
  }
  return FIRST;
}

export function saveBones(n: number, now = Date.now()): void {
  try {
    localStorage.setItem(KEY, `${n}@${now}`);
  } catch {
    // 不給存就算了，這次還是照樣堆
  }
}
