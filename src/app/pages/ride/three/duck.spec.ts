import { Vector3 } from 'three';
import { Duck } from './duck';

const at = (z: number, y = 0) => new Vector3(0, y, z);

describe('遊行遇到騎士要讓路', () => {
  it('靠近就躲進地底，走遠了再冒出來', () => {
    const duck = new Duck(3);
    expect(duck.update(1, at(0), at(10), at(16))).toBe(1);
    expect(duck.update(1, at(0), at(2), at(8))).toBe(0);
    expect(duck.hidden).toBe(true);
    expect(duck.update(1, at(0), at(-3.3), at(-9))).toBe(0); // 剛走開一點還不急著出來
    expect(duck.update(1, at(0), at(-5), at(-11))).toBe(1);
  });

  it('騎士過了、鏡頭還在後面，也不能擋住', () => {
    expect(new Duck(3).update(1, at(0), at(-4), at(4))).toBe(0);
  });

  it('橋上橋下互不相干', () => {
    expect(new Duck(3).update(1, at(0), at(0, 8), at(6, 10))).toBe(1);
  });
});
