import { Object3D } from 'three';
import {
  type Candidate,
  overlap,
  SCENERY_CODE,
  sceneryOf,
  subject,
  tally,
  tile,
} from './photo-facts';

/**
 * 做一張假的 ID 圖：w × h 格，照片在正中間那一半（外圍是照片外面）。
 * paint(x, y, id) 用「由上往下」的座標塗格子（readPixels 讀出來是由下往上，這裡幫忙翻過來）
 */
function idMap(w: number, h: number) {
  const pixels = new Uint8Array(w * h * 4);
  const paint = (x: number, y: number, id: number, code = 1) => {
    const k = ((h - 1 - y) * w + x) * 4;
    pixels[k] = id & 255;
    pixels[k + 1] = id >> 8;
    pixels[k + 2] = code;
  };
  /** 塗一塊：id 是哪個東西（0 是不算數的東西），code 是哪種風景 */
  const rect = (x0: number, y0: number, x1: number, y1: number, id: number, code = 1) => {
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) paint(x, y, id, code);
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

describe('core', () => {
  it('看得到的部分有多少在照片中間那格（九宮格的正中間）', () => {
    // 照片 20×10 格（x 10～30、y 5～15），中間那格是 x 16.7～23.3、y 8.3～11.7
    const { pixels, rect } = idMap(40, 20);
    rect(12, 9, 22, 11, 1); // 10 格寬、2 格高：x 17～21 這 5 格在中間
    const t = tally(pixels, 40, 20).get(1)!;
    const s = subject(slime, t, t, 200);
    expect(s.core).toBeCloseTo(0.5);
  });
});

describe('overlap', () => {
  it('被同一種東西擋住不算擋住，被別的擋住才算', () => {
    const solo = idMap(40, 20);
    solo.rect(14, 7, 18, 9, 1); // 8 格
    const all = idMap(40, 20);
    all.rect(14, 7, 18, 9, 1);
    all.rect(14, 7, 15, 9, 2); // 左邊一行被 2 號擋住（同一種）
    all.rect(17, 7, 18, 9, 3); // 右邊一行被 3 號擋住（別的）
    expect(overlap(solo.pixels, all.pixels, 40, 20, 1, (o) => o === 1)).toBe(4);
    expect(overlap(solo.pixels, all.pixels, 40, 20, 1, (o) => o === 1 || o === 2)).toBe(6);
  });

  it('照片外面的不算', () => {
    const solo = idMap(40, 20);
    solo.rect(0, 0, 4, 4, 1);
    expect(overlap(solo.pixels, solo.pixels, 40, 20, 1, () => true)).toBe(0);
  });
});

describe('sceneryOf', () => {
  it('數照片裡每種風景佔幾成；什麼都沒畫到的是天空，照片外面不算', () => {
    const { pixels, rect } = idMap(40, 20);
    rect(10, 10, 30, 15, 0, SCENERY_CODE.get('sea')!); // 照片下半：海（100 格）
    rect(10, 5, 15, 10, 0, SCENERY_CODE.get('trees')!); // 左上：樹（25 格）
    rect(15, 5, 17, 10, 4, SCENERY_CODE.get('buildings')!); // 景點（4 號）的建築也算風景（10 格）
    rect(0, 0, 10, 20, 0, SCENERY_CODE.get('sea')!); // 照片外面
    const s = sceneryOf(pixels, 40, 20);
    expect(s.sea).toBeCloseTo(0.5);
    expect(s.trees).toBeCloseTo(0.125);
    expect(s.buildings).toBeCloseTo(0.05);
    expect(s.sky).toBeCloseTo(0.325);
    expect(s.rocks).toBeUndefined();
  });
});

describe('tile', () => {
  it('從拼圖剪出其中一張（一排四張）', () => {
    const [w, h] = [3, 2];
    const sheet = new Uint8Array(w * 4 * h * 4 * 4);
    // 第 5 張（從 0 數）在第二排第二格：每一格塗上自己在那張裡的順序
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) sheet[((h + y) * w * 4 + w + x) * 4] = y * w + x + 1;
    const reds = tile(sheet, 5, w, h).filter((_, i) => i % 4 === 0);
    expect([...reds]).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
