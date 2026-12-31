/**
 * 塔底下的骨頭堆到第幾層：記在訪客自己的瀏覽器，下次來從同樣的高度接著堆。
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
const KEY = 'hayama.bones.v1';

const valid = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= FULL;

/**
 * 現在堆到第幾層。網址加 ?bones=0～5 可以指定（5 是滿的，馬上有人來清），方便檢查
 */
export function loadBones(search = globalThis.location?.search ?? ''): number {
  const asked = new URLSearchParams(search).get('bones');
  if (asked && valid(Number(asked))) return Number(asked);
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null && valid(Number(saved))) return Number(saved);
  } catch {
    // 瀏覽器不給存就每次從頭
  }
  return FIRST;
}

export function saveBones(n: number): void {
  try {
    localStorage.setItem(KEY, String(n));
  } catch {
    // 不給存就算了，這次還是照樣堆
  }
}
