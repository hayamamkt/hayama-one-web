// @ts-expect-error 規則檔當純文字讀進來，沒有型別
import rules from '../../../../tools/firestore/firestore.rules' with { loader: 'text' };
import { BLOCKED, isFineInitials, spin } from './initials';

describe('秒數牌的 3 個字元', () => {
  it('只收 3 個大寫英文或數字，不雅的擋掉', () => {
    expect(['YAM', '1P2', '000'].every(isFineInitials)).toBe(true);
    expect(['yam', 'YA', 'YAMA', '葉山一', '', null, 'SEX'].some(isFineInitials)).toBe(false);
  });

  it('上下轉會繞一圈', () => {
    expect(spin('AAA', 0, -1)).toBe('9AA');
    expect(spin('A9A', 1, 1)).toBe('AAA');
    expect(spin('AZA', 1, 1)).toBe('A0A');
  });

  it('擋掉的組合跟資料庫規則一樣', () => {
    const list = /!\(s in \[([\s\S]*?)\]\)/.exec(rules as string)![1]!;
    expect([...list.matchAll(/'(\w+)'/g)].map((m) => m[1])).toEqual(BLOCKED);
  });
});
