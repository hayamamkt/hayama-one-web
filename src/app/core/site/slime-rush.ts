/**
 * 史萊姆大量發生：島上的史萊姆一下子變成一大群，圍在腳踏車附近跳。
 * 這時候拍到史萊姆，照片會蓋上「稀有」印章。
 *
 * 什麼時候發生還沒定（幾種方案列在 devlog/ideas.md，等葉山挑）。
 * 現在只有網址加 ?slimes=rush 才會發生，給預覽看樣子用。
 */
export const RUSH_PARAM = 'slimes';

export function isSlimeRush(param: string | null): boolean {
  return param === 'rush';
}

/** 照片上蓋的印章：目前只有一種 */
export type Stamp = 'slimeRush';
