import { freshPrint, tidyPrint } from './photos';

describe('照片書裡的一張', () => {
  it('剛貼上去：橫的、沒放大、稍微歪一點', () => {
    const p = freshPrint(3, 12345);
    expect(p.order).toBe(3);
    expect(p.frame).toBe('wide');
    expect(p.zoom).toBe(1);
    expect(Math.abs(p.rotate)).toBeLessThanOrEqual(3);
  });

  it('亂七八糟的數字收回合理的範圍', () => {
    const p = tidyPrint({
      order: NaN,
      frame: 'circle' as never,
      zoom: 9,
      x: -5,
      y: 0.4,
      rotate: 270,
    });
    expect(p).toEqual({ order: 0, frame: 'wide', zoom: 3, x: -1, y: 0.4, rotate: -90 });
  });

  it('旋轉繞一圈回到原點', () => {
    expect(tidyPrint({ ...freshPrint(0, 0), rotate: 360 + 15 }).rotate).toBe(15);
    expect(tidyPrint({ ...freshPrint(0, 0), rotate: -190 }).rotate).toBe(170);
  });
});
