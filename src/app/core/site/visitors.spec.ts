import { CHARMS, charmsIn, CharmCase } from './charms';
import { FRAME_COLORS, lookOf } from './outfit';
import { decodeOutfit, encodeOutfit, readPlate } from './visitors';

describe('拿照片換吊飾', () => {
  const photo = (cast: string[], subject: string | null = null) => ({
    island: 'home' as const,
    cast: cast.map((id) => ({ id, n: 1 })),
    subject,
  });
  beforeEach(() => localStorage.clear());

  it('入鏡清單裡有怪物就能換，風景不行', () => {
    expect(charmsIn(photo(['slime', 'trees', 'robot'])).map((c) => c.id)).toEqual([
      'slime',
      'crab',
    ]);
    expect(charmsIn(photo(['dragon_big']))[0]?.id).toBe('dragon');
    expect(charmsIn(photo(['sea', 'chest', 'mimic_cave', 'sigiroll_nest']))).toEqual([]);
    expect(charmsIn(photo([], 'slime_king'))[0]?.id).toBe('slime'); // 舊照片只有主角
  });

  it('一種只能換一個，換過的下次還在', () => {
    const box = new CharmCase();
    expect(box.collect('slime')).toBe(true);
    expect(box.collect('slime')).toBe(false);
    expect(box.tradable(photo(['slime', 'robot'])).map((c) => c.id)).toEqual(['crab']);
    expect(new CharmCase().has('slime')).toBe(true);
    for (const c of CHARMS) box.collect(c.id);
    expect(box.complete()).toBe(true);
  });

  it('吊飾的 id 資料庫收得下、不重複', () => {
    expect(CHARMS.every((c) => /^[a-z0-9]{2,16}$/.test(c.id))).toBe(true);
    expect(new Set(CHARMS.map((c) => c.id)).size).toBe(CHARMS.length);
  });
});

describe('訪客資料', () => {
  it('穿搭寫成號碼再讀回來一樣，規則也收', () => {
    const o = { ...lookOf('man'), frame: FRAME_COLORS[3]!, basket: false };
    const s = encodeOutfit(o);
    expect(s).toMatch(/^[a-z]+(\.[0-9]{1,3}){10,24}$/);
    expect(decodeOutfit(s)).toEqual(o);
    expect(decodeOutfit('man.1.2')).toBeNull();
  });

  it('怪怪的牌子不掛', () => {
    const ok = {
      initials: { stringValue: 'YAM' },
      time: { integerValue: '1234' },
      charms: { arrayValue: { values: [{ stringValue: 'slime' }] } },
    };
    expect(readPlate(ok)).toEqual({ initials: 'YAM', seconds: 123.4, charms: ['slime'] });
    expect(readPlate({ ...ok, charms: { arrayValue: {} } })?.charms).toEqual([]);
    expect(readPlate({ ...ok, time: { integerValue: '10' } })).toBeNull();
    expect(readPlate({ ...ok, initials: { stringValue: 'SEX' } })).toBeNull();
  });
});
