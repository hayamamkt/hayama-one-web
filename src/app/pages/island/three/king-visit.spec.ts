import { ANGER, Pokes } from './king-visit';

describe('Pokes', () => {
  it('連著點會一直數上去，第五下叫來大噗溜王', () => {
    const pokes = new Pokes();
    expect([0, 0.5, 1, 1.5, 2].map((t) => pokes.add(t)).at(-1)).toBe(ANGER);
  });

  it('停太久、或王來過了，就重新數', () => {
    const pokes = new Pokes();
    pokes.add(0);
    expect(pokes.add(5)).toBe(1);
    pokes.add(5.5);
    pokes.reset();
    expect(pokes.add(6)).toBe(1);
  });
});
