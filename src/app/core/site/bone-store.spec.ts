import { FULL, loadBones, saveBones } from './bone-store';

describe('塔底下的骨頭堆', () => {
  beforeEach(() => localStorage.clear());

  it('第一次來還差一點就滿；之後從上次的高度接著堆', () => {
    expect(loadBones('')).toBeGreaterThan(0);
    expect(loadBones('')).toBeLessThan(FULL);
    saveBones(1);
    expect(loadBones('')).toBe(1);
  });

  it('訪客不在的時候也會慢慢長高，頂多堆到滿；舊的紀錄沒有時間，當作滿了', () => {
    const min = 60_000;
    saveBones(1, 0);
    expect(loadBones('', 3 * min)).toBe(1);
    expect(loadBones('', 9 * min)).toBe(3);
    expect(loadBones('', 999 * min)).toBe(FULL);
    localStorage.setItem('hayama.bones.v1', '0');
    expect(loadBones('')).toBe(FULL);
  });

  it('網址可以指定；亂寫的、存壞的都不理', () => {
    saveBones(2);
    expect(loadBones('?bones=5')).toBe(5);
    expect(loadBones('?bones=0')).toBe(0);
    expect(loadBones('?bones=99')).toBe(2);
    expect(loadBones('?bones=')).toBe(2);
    localStorage.setItem('hayama.bones.v1', 'x');
    expect(loadBones('')).toBeLessThan(FULL);
  });
});
