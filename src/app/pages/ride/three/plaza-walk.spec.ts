import island from '../../../../../public/models/island.json';
import home from '../../../../../public/models/ride/home.json';
import { PLAZA_RADIUS } from '../../../shared/three/dice-fountain';
import { trailAt } from './plaza-walk';
import type { RideData } from './road';

const { trails = [] } = home as unknown as RideData;
const [toMuseum, ring, toRoad] = trails;
const PLAZA = island.plaza;

describe('下車走的步道（本島）', () => {
  it('從陳列館大門一路接到骰子廣場裡面', () => {
    const door = toMuseum!.pts[0]!;
    const end = toMuseum!.pts.at(-1)!;
    expect(Math.abs(door[0] - island.buildings.works.x)).toBeLessThan(1);
    expect(Math.hypot(end[0] - PLAZA.x, end[2] - PLAZA.z)).toBeLessThan(PLAZA_RADIUS - 0.3);
  });

  it('石板走道從騎車的路邊接到廣場裡面', () => {
    const road = (home as unknown as RideData).edges.find((e) => e.name === 'plaza')!;
    const stop = toRoad!.pts[0]!;
    const end = toRoad!.pts.at(-1)!;
    const off = Math.min(...road.pts.map((p) => Math.hypot(p[0] - stop[0], p[2] - stop[2])));
    expect(off).toBeLessThan(0.1);
    expect(Math.hypot(end[0] - PLAZA.x, end[2] - PLAZA.z)).toBeLessThan(PLAZA_RADIUS - 0.3);
  });

  it('坡不會太陡，也沒有忽高忽低的台階', () => {
    for (const { pts } of trails)
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!];
        const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
        expect(Math.abs(b[1] - a[1])).toBeLessThanOrEqual(0.4 * run + 0.02);
      }
  });

  it('繞陳列館的步道頭尾相接，而且跟大門那條接在一起', () => {
    const [a, b] = [ring!.pts[0]!, ring!.pts.at(-1)!];
    expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeLessThan(0.1);
    expect(trailAt([toMuseum!], a[0], a[2])).not.toBeNull();
  });

  it('離開步道就不是步道', () => {
    expect(trailAt(trails, 8, -32)).toBeNull(); // 陳列館裡面
    expect(trailAt([], 8, -25)).toBeNull();
  });
});
