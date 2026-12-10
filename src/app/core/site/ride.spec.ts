import { pickIsland, RIDE_ISLANDS } from './ride';

describe('pickIsland', () => {
  it('不會連續兩次抽到同一座島', () => {
    for (const last of RIDE_ISLANDS) {
      for (const r of [0, 0.3, 0.6, 0.99]) {
        expect(pickIsland(last, () => r)).not.toBe(last);
      }
    }
  });

  it('每座島都抽得到', () => {
    const seen = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((r) => pickIsland(null, () => r)));
    expect([...seen].sort()).toEqual([...RIDE_ISLANDS].sort());
  });
});
