import { isSlimeRush } from './slime-rush';

/** 台北時間的某個時刻（UTC+8） */
const taipei = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 14, hour - 8, minute));

describe('史萊姆大量發生', () => {
  it('台北時間晚上 8 點到 9 點之間會發生', () => {
    expect(isSlimeRush(null, taipei(20, 0))).toBe(true);
    expect(isSlimeRush(null, taipei(20, 59))).toBe(true);
  });

  it('其他時間不會發生', () => {
    expect(isSlimeRush(null, taipei(19, 59))).toBe(false);
    expect(isSlimeRush(null, taipei(21, 0))).toBe(false);
    expect(isSlimeRush(null, taipei(8, 30))).toBe(false); // 早上 8 點不算
  });

  it('跨過 UTC 的午夜也算得對', () => {
    // 台北凌晨 2 點是 UTC 前一天的 18 點
    expect(isSlimeRush(null, new Date(Date.UTC(2026, 11, 13, 18)))).toBe(false);
    // 台北晚上 8 點是 UTC 中午 12 點
    expect(isSlimeRush(null, new Date(Date.UTC(2026, 11, 14, 12, 30)))).toBe(true);
  });

  it('網址參數可以強制開、關（給預覽看）', () => {
    expect(isSlimeRush('rush', taipei(10))).toBe(true);
    expect(isSlimeRush('off', taipei(20, 30))).toBe(false);
    expect(isSlimeRush('亂打', taipei(10))).toBe(false);
  });
});
