import { signFace } from './crab-sign';

describe('小螃蟹頭上的牌子', () => {
  it('平常是 1P', () => {
    expect(signFace(0, 0, false, true)).toBe('1P');
  });

  it('晚上從 9 倒數到 0', () => {
    const faces = Array.from({ length: 10 }, (_, s) => signFace(0, s + 0.5, true, true));
    expect(faces.join('')).toBe('9876543210');
  });

  it('被點到就閃「請投幣」，蓋過倒數；減少動態時不閃', () => {
    const at = (left: number, animate = true) => signFace(left, 0, true, animate);
    expect([2.6, 2.3, 2.0].map((s) => at(s))).toEqual(['coin', 'coin-off', 'coin']);
    expect([2.6, 2.3, 2.0].map((s) => at(s, false))).toEqual(['coin', 'coin', 'coin']);
  });
});
