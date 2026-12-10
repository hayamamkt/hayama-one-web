import { DEFAULT_OUTFIT, PALETTE, parseOutfit, RIDER_IDS, RIDERS, riderOf } from './outfit';

describe('換裝', () => {
  it('沒存過、亂掉的資料都換回預設的那一套', () => {
    expect(parseOutfit(null)).toEqual(DEFAULT_OUTFIT);
    expect(parseOutfit('壞掉')).toEqual(DEFAULT_OUTFIT);
    expect(parseOutfit({ hat: 'crown', shirt: 'red', basket: 'yes' })).toEqual(DEFAULT_OUTFIT);
  });

  it('存過的資料原樣讀回來', () => {
    const o = { ...RIDERS.misaki };
    expect(parseOutfit(JSON.parse(JSON.stringify(o)))).toEqual(o);
  });

  it('認得出是哪個人的原樣，換過一件就不算', () => {
    for (const id of RIDER_IDS) expect(riderOf({ ...RIDERS[id] })).toBe(id);
    expect(riderOf({ ...RIDERS.aoi, shoe: '#2B2F36' })).toBeNull();
  });

  it('每個人身上的顏色都在色盤裡，換裝面板才選得回來', () => {
    for (const id of RIDER_IDS) {
      for (const part of Object.keys(PALETTE) as (keyof typeof PALETTE)[]) {
        expect(PALETTE[part] as readonly string[]).toContain(RIDERS[id][part]);
      }
    }
  });
});
