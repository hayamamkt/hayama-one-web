import { type PhotoFacts, pickLine, scorePhoto, starsOf, type Subject } from './photo-score';

/** 一個剛剛好的景點：大小適中、落在左上的三分點、沒被擋住 */
const spot = (over: Partial<Subject> = {}): Subject => ({
  kind: 'spot',
  id: 'room',
  area: 0.15,
  cut: 0,
  x: 1 / 3,
  y: 1 / 3,
  visible: 1,
  ...over,
});

const shot = (subjects: Subject[], over: Partial<PhotoFacts> = {}): PhotoFacts => ({
  subjects,
  pitch: 0,
  sun: 120,
  ...over,
});

const keys = (facts: PhotoFacts) => scorePhoto(facts).notes.map((n) => n.key);

describe('scorePhoto', () => {
  it('構圖剛好的景點拿高分，評語說好話', () => {
    const r = scorePhoto(shot([spot()]));
    expect(r.score).toBe(85);
    expect(r.stars).toBe(5);
    expect(r.main?.id).toBe('room');
    expect(r.comment).toBe('great');
  });

  it('站在最佳拍照點拍那個景點：多加分，評語揭曉', () => {
    const r = scorePhoto(shot([spot()], { best: ['room'] }));
    expect(r.score).toBe(95);
    expect(keys(shot([spot()], { best: ['room'] }))).toContain('best');
    expect(r.comment).toBe('best');
  });

  it('最佳拍照點是別的景點的：不加分', () => {
    expect(keys(shot([spot()], { best: ['plaza'] }))).not.toContain('best');
  });

  it('什麼都沒拍到：分數很低', () => {
    const r = scorePhoto(shot([]));
    expect(r.score).toBeLessThan(20);
    expect(r.main).toBeNull();
    expect(r.comment).toBe('nothing');
  });

  it('遠方一個小點不算拍到', () => {
    expect(scorePhoto(shot([spot({ area: 0.001 })])).main).toBeNull();
  });

  it('主角太小、被切掉、被擋住都扣分', () => {
    const good = scorePhoto(shot([spot()])).score;
    for (const bad of [spot({ area: 0.01 }), spot({ cut: 0.5 }), spot({ visible: 0.3 })]) {
      expect(scorePhoto(shot([bad])).score).toBeLessThan(good);
    }
    expect(scorePhoto(shot([spot({ visible: 0.3 })])).comment).toBe('blocked');
  });

  it('三分點比正中間好，正中間比歪到角落好', () => {
    const thirds = scorePhoto(shot([spot()])).score;
    const center = scorePhoto(shot([spot({ x: 0.5, y: 0.5 })])).score;
    const corner = scorePhoto(shot([spot({ x: 0.95, y: 0.95 })])).score;
    expect(thirds).toBeGreaterThan(center);
    expect(center).toBeGreaterThan(corner);
  });

  it('抬頭拍天空、低頭拍地板、逆光都扣分', () => {
    expect(keys(shot([spot()], { pitch: 60 }))).toContain('sky');
    expect(keys(shot([spot()], { pitch: -60 }))).toContain('ground');
    expect(keys(shot([spot()], { sun: 10 }))).toContain('backlit');
  });

  it('史萊姆亂入加分；史萊姆比景點大就變主角', () => {
    const slime: Subject = { kind: 'slime', area: 0.02, cut: 0, x: 0.7, y: 0.6, visible: 1 };
    expect(keys(shot([spot(), slime]))).toContain('cameo');
    const big = scorePhoto(shot([spot({ area: 0.03 }), { ...slime, area: 0.2 }]));
    expect(big.main?.kind).toBe('slime');
    expect(big.notes.map((n) => n.key)).toContain('slimeStar');
  });

  it('拍到寶箱怪：大加分，評語一定講寶箱怪', () => {
    const mimic: Subject = { kind: 'mimic', area: 0.1, cut: 0, x: 0.5, y: 0.5, visible: 1 };
    const r = scorePhoto(shot([spot({ visible: 0.2 }), mimic]));
    expect(r.main?.kind).toBe('mimic');
    expect(r.comment).toBe('mimic');
    expect(r.notes.map((n) => n.key)).toContain('mimic');
  });

  it('分數在 0～100 之間，評語加起來就是分數（沒超出範圍時）', () => {
    const r = scorePhoto(shot([spot({ x: 0.8, y: 0.2, area: 0.03 })], { pitch: 50 }));
    expect(r.score).toBe(r.notes.reduce((n, note) => n + note.points, 0));
    expect(scorePhoto(shot([], { pitch: -80, sun: 0 })).score).toBeGreaterThanOrEqual(0);
  });
});

describe('starsOf、pickLine', () => {
  it('分數換成星星', () => {
    expect([0, 1, 20, 21, 59, 100].map(starsOf)).toEqual([0, 1, 1, 2, 3, 5]);
  });

  it('同一個 seed 挑到同一句', () => {
    const lines = ['a', 'b', 'c'];
    expect(pickLine(lines, 7)).toBe(pickLine(lines, 7));
    expect(new Set([0, 1, 2].map((s) => pickLine(lines, s))).size).toBe(3);
  });
});
