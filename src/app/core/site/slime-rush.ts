/**
 * 史萊姆大量發生：島上的史萊姆一下子變成一大群，圍在腳踏車附近跳。
 * 大噗溜王也只在這時候出來遊行。這時候拍到史萊姆，照片會蓋上「稀有」印章。
 *
 * 什麼時候發生：固定時段，台北時間每晚 8 點到 9 點（RUSH_HOUR）。進騎車頁的那一刻決定，騎到一半不會變。
 * 對外先保密（開發日誌只說「驚喜」），不要寫進文章。
 *
 * 網址參數給預覽用：?slimes=rush 不管幾點都發生，?slimes=off 不管幾點都不發生
 */
export const RUSH_PARAM = 'slimes';

/** 大量發生的時段：台北時間幾點開始，持續一小時 */
export const RUSH_HOUR = 20;

/** 台北時間（UTC+8，台灣沒有日光節約時間）的幾點 */
function taipeiHour(now: Date): number {
  return (now.getUTCHours() + 8) % 24;
}

/** 現在有沒有大量發生：網址參數優先，沒有就看是不是台北時間的那一小時 */
export function isSlimeRush(param: string | null, now = new Date()): boolean {
  if (param === 'rush') return true;
  if (param === 'off') return false;
  return taipeiHour(now) === RUSH_HOUR;
}

/** 照片上蓋的印章：目前只有一種 */
export type Stamp = 'slimeRush';
