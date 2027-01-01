import { type Hour, HOURS } from '../../core/site/daylight';
import { beamFrom, litOf, needsLamps, SkyCycle, SUN, sunDisc, turnedOn } from './sky-cycle';

/** 一路演到停，記下經過哪些天色 */
function play(cycle: SkyCycle): Hour[] {
  const seen: Hour[] = [];
  let from = cycle.now.a;
  for (let i = 0; i < 1000 && cycle.update(0.1); i++) {
    const { a } = cycle.now;
    if (a !== from) seen.push((from = a));
  }
  return seen;
}

describe('SkyCycle', () => {
  it('白天到夜晚會經過夕陽，夜晚到白天會經過日出', () => {
    const cycle = new SkyCycle();
    cycle.set('night');
    expect(play(cycle)).toEqual(['dusk', 'night']);
    cycle.set('day');
    expect(play(cycle)).toEqual(['dawn', 'day']);
  });

  it('隔壁的直接過去', () => {
    const cycle = new SkyCycle();
    cycle.set('dusk', true);
    expect(cycle.now).toEqual({ a: 'dusk', b: 'dusk', k: 0 });
    cycle.set('day');
    expect(play(cycle)).toEqual(['day']);
  });

  it('從哪裡跳到哪裡都最多兩段，不會繞一整天', () => {
    for (const from of HOURS)
      for (const to of HOURS) {
        const cycle = new SkyCycle();
        cycle.set(from, true);
        cycle.set(to);
        const seen = play(cycle);
        expect(seen.length).toBeLessThanOrEqual(2);
        expect(cycle.now).toEqual({ a: to, b: to, k: 0 });
      }
  });

  it('日出換夕陽路過白天，燈不會關掉又打開', () => {
    const cycle = new SkyCycle();
    cycle.set('dawn', true);
    cycle.set('dusk');
    while (cycle.update(0.1)) expect(needsLamps(cycle.now)).toBe(true);
  });

  it('變到一半反悔，原路退回去，不會跳一下', () => {
    const cycle = new SkyCycle();
    cycle.set('night');
    for (let i = 0; i < 20; i++) cycle.update(0.1);
    const before = litOf(cycle.now);
    cycle.set('day');
    expect(litOf(cycle.now)).toBeCloseTo(before);
    expect(play(cycle)).toEqual(['day']);
  });
});

describe('太陽和燈', () => {
  it('白天的光照舊', () => {
    const { dir, dim } = beamFrom({ a: 'day', b: 'day', k: 0 });
    expect(dir.distanceTo(SUN)).toBeLessThan(1e-9);
    expect(dim).toBe(1);
  });

  it('太陽換月亮的那一刻，光是暗的', () => {
    expect(beamFrom({ a: 'dusk', b: 'night', k: 0.5 }).dim).toBe(0);
  });

  it('傍晚沉到海面下，清晨在另一邊', () => {
    expect(sunDisc({ a: 'dusk', b: 'dusk', k: 0 }).y).toBeGreaterThan(0);
    expect(sunDisc({ a: 'dusk', b: 'night', k: 0.9 }).y).toBeLessThan(0);
    expect(sunDisc({ a: 'dusk', b: 'dusk', k: 0 }).x).toBeLessThan(0);
    expect(sunDisc({ a: 'dawn', b: 'dawn', k: 0 }).x).toBeGreaterThan(0);
  });

  it('燈一盞一盞亮：白天全暗、夜晚全亮、傍晚亮一部分', () => {
    const lamps = Array.from({ length: 30 }, (_, i) => i);
    const on = (lit: number) => lamps.filter((i) => turnedOn(i, lit) > 0.99).length;
    expect(lamps.every((i) => turnedOn(i, 0) === 0)).toBe(true);
    expect(on(1)).toBe(30);
    expect(on(0.6)).toBeGreaterThan(10);
    expect(on(0.6)).toBeLessThan(25);
  });
});
