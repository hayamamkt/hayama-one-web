import { Object3D } from 'three';
import { type Candidate, subject, tally } from './photo-facts';

/**
 * 做一張假的 ID 圖：w × h 格，照片在正中間那一半（外圍是照片外面）。
 * paint(x, y, id) 用「由上往下」的座標塗格子（readPixels 讀出來是由下往上，這裡幫忙翻過來）
 */
function idMap(w: number, h: number) {
  const pixels = new Uint8Array(w * h * 4);
  const paint = (x: number, y: number, id: number) => {
    const k = ((h - 1 - y) * w + x) * 4;
    pixels[k] = id & 255;
    pixels[k + 1] = id >> 8;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, id: number) => {
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) paint(x, y, id);
  };
  return { pixels, rect };
}

const slime: Candidate = { kind: 'slime', parts: [new Object3D()] };

describe('tally', () => {
  it('數每種顏色有幾格，照片裡面的框起來（照片座標）', () => {
    // 40×20 的圖，照片是 x 10～30、y 5～15
    const { pixels, rect } = idMap(40, 20);
    rect(14, 7, 18, 9, 1); // 照片裡：左上角 (4, 2)，4×2 格
    rect(0, 0, 2, 2, 2); // 照片外面
    const t = tally(pixels, 40, 20);
    const one = t.get(1)!;
    expect([one.all, one.inside]).toEqual([8, 8]);
    for (const [got, want] of [
      [one.u0, 0.2],
      [one.u1, 0.4],
      [one.v0, 0.2],
      [one.v1, 0.4],
    ])
      expect(got).toBeCloseTo(want);
    expect(t.get(2)?.all).toBe(4);
    expect(t.get(2)?.inside).toBe(0);
    expect(t.has(0)).toBe(false);
  });

  it('編號超過 255 也分得出來', () => {
    const { pixels, rect } = idMap(40, 20);
    rect(10, 5, 11, 6, 300);
    expect(tally(pixels, 40, 20).get(300)?.inside).toBe(1);
  });
});

describe('subject', () => {
  const cells = 20 * 10;

  it('整個在照片裡、沒被擋住', () => {
    const { pixels, rect } = idMap(40, 20);
    rect(14, 7, 18, 9, 1);
    const t = tally(pixels, 40, 20).get(1)!;
    const s = subject(slime, t, t, cells);
    expect(s.area).toBeCloseTo(8 / cells);
    expect(s.cut).toBe(0);
    expect(s.visible).toBe(1);
    expect(s.x).toBeCloseTo(0.3);
    expect(s.y).toBeCloseTo(0.3);
  });

  it('一半跑出照片：算被切掉，面積只算照片裡的', () => {
    const { pixels, rect } = idMap(40, 20);
    rect(26, 7, 34, 9, 1); // 右邊一半超出照片（x 30 以後）
    const t = tally(pixels, 40, 20).get(1)!;
    const s = subject(slime, t, t, cells);
    expect(s.cut).toBeCloseTo(0.5);
    expect(s.area).toBeCloseTo(8 / cells);
  });

  it('前面有樹擋住一半：看得到的比例是一半', () => {
    const whole = idMap(40, 20);
    whole.rect(14, 7, 18, 9, 1);
    const seen = idMap(40, 20);
    seen.rect(16, 7, 18, 9, 1); // 左半邊被塗黑（樹）
    const s = subject(
      slime,
      tally(seen.pixels, 40, 20).get(1)!,
      tally(whole.pixels, 40, 20).get(1)!,
      cells,
    );
    expect(s.visible).toBeCloseTo(0.5);
    expect(s.area).toBeCloseTo(8 / cells); // 面積照原本的大小算，擋住另外扣
  });

  it('只有方框的景點：面積打折', () => {
    const { pixels, rect } = idMap(40, 20);
    rect(14, 7, 18, 9, 1);
    const t = tally(pixels, 40, 20).get(1)!;
    const s = subject({ kind: 'spot', id: 'x' }, t, t, cells);
    expect(s.area).toBeCloseTo((8 / cells) * 0.7);
  });
});
