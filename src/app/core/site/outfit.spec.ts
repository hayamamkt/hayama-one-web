import { en } from '../i18n/dict.en';
import { ja } from '../i18n/dict.ja';
import { zhTW } from '../i18n/dict.zh-tw';
import { DEFAULT_OUTFIT, FRAME_COLORS, lookOf, noBottom, type Outfit, parseOutfit } from './outfit';
import { ITEMS, LOOKS, PARTS, RIDERS } from './rider-kit';

describe('換裝', () => {
  it('沒存過、亂掉的資料都換回預設的那一套', () => {
    expect(parseOutfit(null)).toEqual(DEFAULT_OUTFIT);
    expect(parseOutfit('壞掉')).toEqual(DEFAULT_OUTFIT);
    expect(
      parseOutfit({
        rider: 'cat',
        pick: { top: 999, hat: -1, hair: 1.5 },
        frame: 'red',
        basket: 'yes',
      }),
    ).toEqual(DEFAULT_OUTFIT);
  });

  it('存過的資料原樣讀回來', () => {
    const o: Outfit = {
      rider: 'man',
      pick: { ...LOOKS.man.pick, hat: 9, top: 12, wear: 6 },
      frame: FRAME_COLORS[2],
      basket: false,
    };
    expect(parseOutfit(JSON.parse(JSON.stringify(o)))).toEqual(o);
  });

  it('舊版（男生女生、三種上衣那時候）存的資料：換成男孩或女孩，車子的顏色和籃子留著', () => {
    const old = { gender: 'boy', hat: 'straw', top: 'tee', frame: '#e0452f', basket: false };
    expect(parseOutfit(old)).toEqual({ ...lookOf('boy'), frame: '#E0452F', basket: false });
    expect(parseOutfit({ gender: 'girl' }).rider).toBe('girl');
  });

  it('換人：穿上那個人的預設造型，車子照舊', () => {
    const mine: Outfit = { ...DEFAULT_OUTFIT, frame: FRAME_COLORS[3], basket: false };
    expect(lookOf('woman', mine)).toEqual({
      rider: 'woman',
      pick: LOOKS.woman.pick,
      frame: FRAME_COLORS[3],
      basket: false,
    });
  });

  it('洋裝不用穿下身', () => {
    const dress = ITEMS.top.findIndex((t) => t.value === 'Top_Frock');
    expect(noBottom({ ...DEFAULT_OUTFIT.pick, top: dress })).toBe(true);
    expect(noBottom(DEFAULT_OUTFIT.pick)).toBe(false);
  });

  it('四個人的預設造型，每一項都挑得到', () => {
    for (const r of RIDERS)
      for (const p of PARTS) expect(ITEMS[p][LOOKS[r].pick[p]], `${r} ${p}`).toBeDefined();
  });

  it('三種語言：每個部位的名稱跟衣櫃清單一樣多', () => {
    for (const dict of [zhTW, en, ja]) {
      const w = dict.ride.wardrobe;
      for (const p of PARTS) {
        expect(w.items[p].length, `${dict.site.name} ${p}`).toBe(ITEMS[p].length);
        for (const name of w.items[p]) expect(name.trim()).not.toBe('');
      }
    }
  });

  it('車架色票都是色碼，而且沒有重複', () => {
    for (const c of FRAME_COLORS) expect(c).toMatch(/^#[0-9A-F]{6}$/);
    expect(new Set(FRAME_COLORS).size).toBe(FRAME_COLORS.length);
  });
});
