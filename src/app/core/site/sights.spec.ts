import { DICT_LOADERS } from '../i18n/dicts';
import { castName } from './photo-lines';
import { THINGS, VIEWS } from './photo-score';
import { RIDE_ISLANDS } from './ride';
import { NOWHERE, sightsOf } from './sights';

describe('照片書的總數', () => {
  it('評分系統認得的每一樣都算進某座島，或寫明現在拍不到', () => {
    const listed = new Set<string>([...RIDE_ISLANDS.flatMap(sightsOf), ...NOWHERE]);
    expect([...THINGS, ...VIEWS].filter((id) => !listed.has(id))).toEqual([]);
  });

  it('同一座島不重複算，也不算拍不到的', () => {
    for (const island of RIDE_ISLANDS) {
      const sights = sightsOf(island);
      expect(new Set(sights).size).toBe(sights.length);
      expect(sights.filter((id) => NOWHERE.includes(id))).toEqual([]);
    }
  });

  it('每一樣三種語言都有名字', async () => {
    for (const load of Object.values(DICT_LOADERS)) {
      const { ride } = await load();
      for (const id of RIDE_ISLANDS.flatMap(sightsOf))
        expect(castName(ride, id), id).not.toBe(ride.score.subjects.thing);
    }
  });
});
