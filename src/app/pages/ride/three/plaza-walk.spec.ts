import island from '../../../../../public/models/island.json';
import home from '../../../../../public/models/ride/home.json';
import { PLAZA_RADIUS } from '../../../shared/three/dice-fountain';
import { Group, Scene, Vector3 } from 'three';
import type { Bike } from './bike';
import { PLAZA_NEAR, PlazaWalk, trailAt } from './plaza-walk';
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

describe('在步道上走路', () => {
  const Y = 0.14;
  const area = {
    center: new Vector3(PLAZA.x, Y, PLAZA.z),
    radius: PLAZA_RADIUS,
    keepOut: 5.2,
    mouth: new Vector3(...toRoad!.pts.at(-1)!),
    stop: new Vector3(...toRoad!.pts[0]!),
    halfWidth: 1.5,
    surfaceY: Y,
  };
  const start = (at = area.stop) => {
    const root = new Group();
    const bike = { root: new Group(), lend: () => ({ root, eye: 1.5, stroll: () => {} }) };
    bike.root.position.copy(at);
    return PlazaWalk.start(bike as unknown as Bike, new Scene(), area, [], trails)!;
  };

  /** 朝步道的方向偏 off 度一直推，每一格都要有前進 */
  const stuck = (off: number) => {
    const walk = start();
    let still = 0;
    for (const { pts } of [toMuseum!, ring!])
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!];
        walk.position.set(...a);
        walk.view = Math.atan2(b[0] - a[0], b[2] - a[2]) + (off * Math.PI) / 180;
        walk.input = { x: 0, y: 1 };
        for (let f = 0; f < 30; f++) {
          const { x, z } = walk.position;
          walk.update(1 / 60);
          if (Math.hypot(walk.position.x - x, walk.position.z - z) < 1e-6) still++;
        }
      }
    return still / ((toMuseum!.pts.length + ring!.pts.length - 2) * 30);
  };

  it('走歪了會順著邊邊滑過去，不會停住', () => {
    for (const off of [0, 20, -20, 40, -40]) expect(stuck(off)).toBeLessThan(0.03);
  });

  it('方向照鏡頭：按右就往畫面的右邊走', () => {
    const walk = start();
    walk.position.set(PLAZA.x, Y, PLAZA.z + 7.4);
    walk.view = 0; // 看向 +z，畫面的右邊是 -x
    walk.input = { x: 1, y: 0 };
    for (let f = 0; f < 10; f++) walk.update(1 / 60);
    expect(walk.position.x).toBeLessThan(PLAZA.x - 0.2);
  });

  it('車子停在定點附近哪裡，下車都走得動，也走得到廣場', () => {
    const road = (home as unknown as RideData).edges.find((e) => e.name === 'plaza')!;
    const spots = road.pts
      .map((p) => new Vector3(...p))
      .filter((p) => Math.hypot(p.x - area.stop.x, p.z - area.stop.z) < PLAZA_NEAR);
    expect(spots.length).toBeGreaterThan(4);
    for (const at of spots) {
      const walk = start(at);
      const { x, z } = walk.position;
      walk.input = { x: 0, y: 1 };
      for (let k = 0; k < 8; k++) {
        walk.position.setX(x).setZ(z);
        walk.view = (k * Math.PI) / 4;
        walk.update(1 / 60);
        expect(Math.hypot(walk.position.x - x, walk.position.z - z)).toBeGreaterThan(0.005);
      }
      for (const goal of [area.stop, area.mouth])
        for (let f = 0; f < 600; f++) {
          walk.view = Math.atan2(goal.x - walk.position.x, goal.z - walk.position.z);
          walk.update(1 / 60);
        }
      expect(walk.position.setY(0).distanceTo(area.mouth.clone().setY(0))).toBeLessThan(0.3);
    }
  });
});
