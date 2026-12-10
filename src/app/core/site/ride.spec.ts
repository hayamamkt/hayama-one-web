import { challengeValue, formatTime, parseChallenge, pickIsland, RIDE_ISLANDS } from './ride';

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

describe('星星挑戰', () => {
  it('時間寫成 分:秒.十分之一秒', () => {
    expect(formatTime(222.5)).toBe('3:42.5');
    expect(formatTime(42.04)).toBe('0:42.0');
    expect(formatTime(59.96)).toBe('1:00.0');
    expect(formatTime(-1)).toBe('0:00.0');
  });

  it('挑戰連結的參數來回轉換', () => {
    expect(challengeValue(222.5)).toBe('2225');
    expect(parseChallenge(challengeValue(222.5))).toBe(222.5);
  });

  it('亂打的參數當作沒有挑戰', () => {
    for (const v of [null, '', 'abc', '-5', '0', '1.5', '999999', '36000']) {
      expect(parseChallenge(v)).toBeNull();
    }
  });
});
