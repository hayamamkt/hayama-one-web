import { decodeRoute, encodeRoute, routeAt, RouteRecorder } from './route';

const known = (e: string) => ['pier', 'sea_1', 'hill'].includes(e);

/** 從 pier 騎到 sea_1，再倒著騎 hill */
function trip(seconds = 30): string | null {
  const rec = new RouteRecorder();
  const legs = [
    { edge: 'pier', dir: 1 },
    { edge: 'sea_1', dir: 1 },
    { edge: 'hill', dir: -1 },
  ] as const;
  for (const { edge, dir } of legs) {
    for (let t = 0; t < seconds; t += 0.1) {
      const u = t / seconds;
      rec.add(0.1, edge, dir > 0 ? u : 1 - u, dir, true);
    }
  }
  return rec.finish();
}

describe('騎過的路線', () => {
  it('壓成文字再讀回來，路和時間都一樣', () => {
    const text = trip()!;
    expect(text).toMatch(/^[a-z0-9_:;,.]+$/);
    const points = decodeRoute(text, known)!;
    expect(encodeRoute(points)).toBe(text);
    expect(routeAt(points, 15)).toMatchObject({ edge: 'pier', dir: 1 });
    expect(routeAt(points, 15).k).toBeCloseTo(0.5, 1);
    expect(routeAt(points, 75)).toMatchObject({ edge: 'hill', dir: -1 });
    expect(routeAt(points, 999).edge).toBe('hill');
  });

  it('騎很久也塞得進資料庫', () => {
    const text = trip(3000)!;
    expect(text.length).toBeLessThanOrEqual(5800);
    expect(decodeRoute(text, known)).not.toBeNull();
  });

  it('停下來發呆的時間不算', () => {
    const rec = new RouteRecorder();
    for (let i = 0; i < 200; i++) rec.add(0.1, 'pier', i / 200, 1, true);
    for (let i = 0; i < 6000; i++) rec.add(0.1, 'pier', 1, 1, false);
    for (let i = 0; i < 100; i++) rec.add(0.1, 'sea_1', i / 100, 1, true);
    expect(decodeRoute(rec.finish()!, known)!.at(-1)!.t).toBeLessThan(33);
  });

  it('太短、亂寫、島上沒有的路都不要', () => {
    expect(new RouteRecorder().finish()).toBeNull();
    for (const bad of ['', 'x', 'moon:0,0;1000,300', 'pier:0,300;1000,0', 'pier:0,0;2000,300'])
      expect(decodeRoute(bad, known)).toBeNull();
  });
});
