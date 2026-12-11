import { DEFAULT_OUTFIT, FRAMES, LOOK_IDS, LOOKS, parseOutfit } from './outfit';

describe('換裝', () => {
  it('沒存過、亂掉的資料都換回預設的那一套', () => {
    expect(parseOutfit(null)).toEqual(DEFAULT_OUTFIT);
    expect(parseOutfit('壞掉')).toEqual(DEFAULT_OUTFIT);
    expect(parseOutfit({ gender: 'cat', look: 'tux', hat: 'crown', basket: 'yes' })).toEqual(
      DEFAULT_OUTFIT,
    );
  });

  it('存過的資料原樣讀回來', () => {
    const o = { gender: 'boy', look: 'sunny', hat: 'cap', frame: FRAMES[2], basket: false };
    expect(parseOutfit(JSON.parse(JSON.stringify(o)))).toEqual(o);
  });

  it('舊版（選人那時候）存的資料：留得住的留下，其他換成預設', () => {
    const old = {
      skin: '#F2C7A5',
      hat: 'straw',
      shirt: '#4FB3A9',
      frame: '#E0452F',
      basket: false,
    };
    expect(parseOutfit(old)).toEqual({
      ...DEFAULT_OUTFIT,
      hat: 'straw',
      frame: '#E0452F',
      basket: false,
    });
  });

  it('每一套穿搭的顏色都是色碼，款式都是模型裡有的', () => {
    for (const id of LOOK_IDS) {
      const l = LOOKS[id];
      for (const c of [l.topColor, l.pantsColor, l.shoe, l.hat])
        expect(c).toMatch(/^#[0-9A-F]{6}$/i);
      expect(['sweater', 'hoodie', 'tee']).toContain(l.top);
      expect(['long', 'shorts']).toContain(l.pants);
    }
  });
});
