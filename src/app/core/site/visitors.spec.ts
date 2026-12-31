import { LANGS } from '../i18n/langs';
import { CHARMS, charmsIn, CharmCase, charmsOf } from './charms';
import { BRANCH, branchOf } from './koko-branch';
import { FRAME_COLORS, lookOf, type Outfit } from './outfit';
import { HOME_ISLAND, SEA_ISLANDS } from './ride';
import { ITEMS, LOOKS, PARTS } from './rider-kit';
import { decodeOutfit, encodeOutfit, readPlate } from './visitors';

describe('拿照片換吊飾', () => {
  const photo = (cast: string[], subject: string | null = null) => ({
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

describe('離島的分店', () => {
  it('本島是本店；離島每座都有一家，店長的名字和變裝都不一樣', () => {
    expect(branchOf(HOME_ISLAND)).toBeNull();
    const all = SEA_ISLANDS.map((i) => branchOf(i)!);
    expect(all.every(Boolean)).toBe(true);
    expect(new Set(all.map((b) => b.look)).size).toBe(SEA_ISLANDS.length);
    for (const lang of LANGS) {
      expect(new Set(all.map((b) => b.name[lang])).size).toBe(SEA_ISLANDS.length);
      for (const b of all) {
        expect(b.enter[lang].length).toBe(b.enter['zh-tw'].length);
        expect(b.deny[lang].length).toBe(b.deny['zh-tw'].length);
      }
      expect(Object.values(BRANCH).every((say) => say[lang])).toBe(true);
    }
  });

  it('還沒有自己怪物的島換本島那一套，跟本店收進同一本', () => {
    for (const island of SEA_ISLANDS) expect(charmsOf(island)).toEqual(charmsOf(HOME_ISLAND));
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

  it('每個部位都挑最後一號，資料庫還是收得下，讀回來也一樣', () => {
    const last = Object.fromEntries(PARTS.map((p) => [p, ITEMS[p].length - 1]));
    const o = { ...lookOf('woman'), pick: last as Outfit['pick'], frame: FRAME_COLORS.at(-1)! };
    const s = encodeOutfit(o);
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s).toMatch(/^[a-z]+(\.[0-9]{1,3}){10,24}$/);
    expect(decodeOutfit(s)).toEqual(o);
  });

  it('加花紋、五官、身高體型之前存的穿搭照樣讀得到，缺的用那個人的預設', () => {
    const o = decodeOutfit('man.2.4.1.8.1.11.3.2.1.4.5.6.1.2.3.0');
    expect(o).toMatchObject({ rider: 'man', frame: FRAME_COLORS[3], basket: false });
    expect(o!.pick).toEqual({
      ...LOOKS.man.pick,
      ...{ skin: 2, hair: 4, hair_color: 1, hat: 8, glasses: 1, top: 11, top_color: 3 },
      ...{ bottom: 2, bottom_color: 1, socks: 4, shoes: 5, shoes_color: 6, wear: 1, wear_color: 2 },
    });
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
