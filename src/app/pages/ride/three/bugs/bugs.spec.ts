import { Vector3 } from 'three';
import home from '../../../../../../public/models/ride/home.json';
import { type RideData, RoadNet } from '../road';
import { findHomes, type Home, nearestHome } from './bug-homes';
import { shine } from './night-bugs';
import { startles } from './swarm';

const net = new RoadNet(home as unknown as RideData);
const at = (x: number, z = 0): Home => ({ at: new Vector3(x, 0, z), perches: [] });

describe('蟲的家', () => {
  it('只挑離路近的，熱鬧的先挑，彼此隔開', () => {
    const [x, y, z] = net.edges[0]!.at(net.edges[0]!.length / 2);
    const lone = new Vector3(x + 3, y, z);
    const crowd = [0, 0.4, 0.8].map((d) => new Vector3(x - 3, y, z + d));
    const far = new Vector3(x, y, z + 500);
    const rule = { road: [0, 6], gap: 2, around: 1.5, max: 9 } as const;
    const homes = findHomes([lone, ...crowd, far], net, rule);
    expect(homes.length).toBe(2);
    expect(homes[0]!.perches.length).toBe(3);
    expect(homes[1]!.at).toBe(lone);
    expect(findHomes([lone, ...crowd], net, { ...rule, max: 1 }).length).toBe(1);
  });

  it('跟著騎的人搬到最近的家，差不多遠就不搬，太遠就沒有', () => {
    const homes = [at(0), at(20)];
    expect(nearestHome(homes, null, new Vector3(3, 0, 0), 30)).toBe(homes[0]);
    expect(nearestHome(homes, homes[0]!, new Vector3(12, 0, 0), 30)).toBe(homes[0]);
    expect(nearestHome(homes, homes[0]!, new Vector3(18, 0, 0), 30)).toBe(homes[1]);
    expect(nearestHome(homes, homes[0]!, new Vector3(90, 0, 0), 30)).toBeNull();
  });
});

describe('蟲的膽子', () => {
  const nerves = { speed: 3.2, near: 9, calm: 9 };
  it('騎太快又靠近才會嚇到；慢慢騎、離得遠都沒事', () => {
    expect(startles(nerves, 5.5, 6)).toBe(true);
    expect(startles(nerves, 2, 1)).toBe(false);
    expect(startles(nerves, 5.5, 20)).toBe(false);
  });

  it('螢火蟲有亮有暗，暗的時間比較長', () => {
    const lit = Array.from({ length: 340 }, (_, i) => shine(i / 100)).filter((v) => v > 0.3);
    expect(Math.max(...lit)).toBe(1);
    expect(lit.length / 340).toBeGreaterThan(0.35);
    expect(lit.length / 340).toBeLessThan(0.6);
  });
});
