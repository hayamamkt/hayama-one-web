import { DEFAULT_OUTFIT, type Outfit, PALETTE, parseOutfit } from './outfit';

describe('換裝', () => {
  it('沒存過、亂掉的資料都換回預設的那一套', () => {
    expect(parseOutfit(null)).toEqual(DEFAULT_OUTFIT);
    expect(parseOutfit('壞掉')).toEqual(DEFAULT_OUTFIT);
    expect(
      parseOutfit({ gender: 'cat', hat: 'crown', top: 'tux', topColor: 'red', basket: 'yes' }),
    ).toEqual(DEFAULT_OUTFIT);
  });

  it('存過的資料原樣讀回來', () => {
    const o: Outfit = {
      gender: 'boy',
      hat: 'cap',
      hatColor: PALETTE.hatColor[1],
      top: 'tee',
      topColor: PALETTE.topColor[2],
      pants: 'shorts',
      pantsColor: PALETTE.pantsColor[1],
      shoe: PALETTE.shoe[3],
      frame: PALETTE.frame[2],
      basket: false,
    };
    expect(parseOutfit(JSON.parse(JSON.stringify(o)))).toEqual(o);
  });

  it('舊版（選穿搭那時候）存的資料：留得住的留下，其他換成預設', () => {
    const old = { gender: 'boy', look: 'sunny', hat: 'straw', frame: '#E0452F', basket: false };
    expect(parseOutfit(old)).toEqual({
      ...DEFAULT_OUTFIT,
      gender: 'boy',
      hat: 'straw',
      frame: '#E0452F',
      basket: false,
    });
  });

  it('色票都是色碼，而且沒有重複', () => {
    for (const colors of Object.values(PALETTE)) {
      for (const c of colors) expect(c).toMatch(/^#[0-9A-F]{6}$/i);
      expect(new Set(colors).size).toBe(colors.length);
    }
  });
});
