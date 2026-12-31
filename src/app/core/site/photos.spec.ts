import { BOOK_SIZE, freshPrint, Photos, tidyPrint } from './photos';
import { isOpenIsland, type RideIsland } from './ride';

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

describe('照片書貼滿了', () => {
  it(`一本最多 ${BOOK_SIZE} 張，再貼就留在底片匣`, async () => {
    const make = URL.createObjectURL;
    URL.createObjectURL = () => 'blob:test';
    try {
      const photos = new Photos();
      const shot = (taken: number, island: RideIsland = 'home') =>
        photos.add({
          island,
          taken,
          image: new Blob(),
          score: 50,
          notes: [],
          comment: null,
          subject: null,
          cast: [],
          stamp: null,
          shape: 'wide',
        });
      for (let i = 0; i < BOOK_SIZE; i++) await photos.paste((await shot(i)).id);
      expect(photos.full('home')).toBe(true);

      const extra = await shot(BOOK_SIZE);
      await photos.paste(extra.id);
      expect(photos.book('home').length).toBe(BOOK_SIZE);
      expect(photos.roll('home').map((p) => p.id)).toEqual([extra.id]);

      // 拿掉一張就又有位子
      await photos.unpaste(photos.book('home')[0].id);
      await photos.paste(extra.id);
      expect(photos.all().get(extra.id)?.book).not.toBeNull();

      // 還沒開放的島：照片留著，但不算進「貼了幾張」
      const away = await shot(BOOK_SIZE + 1, 'fuji');
      await photos.paste(away.id);
      expect(photos.all().get(away.id)?.book).not.toBeNull();
      expect(photos.pasted()).toBe(BOOK_SIZE + (isOpenIsland('fuji') ? 1 : 0));
    } finally {
      URL.createObjectURL = make;
    }
  });
});
