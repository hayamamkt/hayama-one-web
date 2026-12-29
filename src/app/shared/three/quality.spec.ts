import { beforeEach, describe, expect, it } from 'vitest';
import { Quality } from './quality';

/** 每格固定 ms 毫秒跑幾秒，回傳降到第幾級 */
function run(q: Quality, ms: number, seconds: number, from = 1000): number {
  for (let t = from; t < from + seconds * 1000; t += ms) q.frame(t);
  return q.index;
}

describe('Quality', () => {
  beforeEach(() => sessionStorage.clear());

  it('跑得動就不降；低耗電模式的每秒 30 格也不降', () => {
    expect(run(new Quality(''), 1000 / 60, 30)).toBe(0);
    expect(run(new Quality(''), 1000 / 30, 30)).toBe(0);
  });

  it('每秒 20 格：暖身後才降，一次一級', () => {
    const q = new Quality('');
    expect(run(q, 50, 4)).toBe(0);
    expect(run(q, 50, 2, 5000)).toBe(1);
  });

  it('一直很慢會降到最低，不會再往下', () => {
    expect(run(new Quality(''), 200, 60)).toBe(3);
  });

  it('偶爾頓一下、切換分頁的空檔不算', () => {
    const q = new Quality('');
    let t = 1000;
    for (let i = 0; i < 3000; i++) q.frame((t += i % 60 === 0 ? 700 : 16));
    q.frame((t += 60000));
    for (let i = 0; i < 600; i++) q.frame((t += 16));
    expect(q.index).toBe(0);
  });

  it('換頁記得降到哪一級', () => {
    const level = run(new Quality(''), 50, 7);
    expect(level).toBeGreaterThan(0);
    expect(new Quality('').index).toBe(level);
  });

  it('網址指定的級數固定不動', () => {
    expect(run(new Quality('?quality=1'), 200, 30)).toBe(1);
    expect(new Quality('?quality=9').index).toBe(3);
  });
});
