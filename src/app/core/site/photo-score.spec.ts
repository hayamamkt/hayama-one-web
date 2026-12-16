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
  it('構圖剛好、整棟入鏡的景點拿高分，評語誇全貌', () => {
    const r = scorePhoto(shot([spot()]));
    expect(r.score).toBe(95);
    expect(r.stars).toBe(5);
    expect(r.main?.id).toBe('room');
    expect(keys(shot([spot()]))).toContain('whole');
    expect(r.comment).toBe('whole');
  });

  it('切掉一點點就沒有全貌，切多一點就扣分', () => {
    expect(keys(shot([spot({ cut: 0.04 })]))).not.toContain('whole');
    expect(keys(shot([spot({ cut: 0.04 })]))).not.toContain('cut');
    expect(keys(shot([spot({ cut: 0.15 })]))).toContain('cut');
    expect(scorePhoto(shot([spot({ cut: 0.15 })])).score).toBeLessThan(
      scorePhoto(shot([spot()])).score - 15,
    );
  });

  it('史萊姆整隻入鏡不算「全貌」（全貌是拍建築）', () => {
    const slime: Subject = { kind: 'slime', area: 0.2, cut: 0, x: 1 / 3, y: 1 / 3, visible: 1 };
    expect(keys(shot([slime]))).not.toContain('whole');
  });

  it('好幾棟一起拍：評語講全家福', () => {
    const r = scorePhoto(shot([spot({ cut: 0.04 }), spot({ id: 'plaza', area: 0.05, x: 0.8 })]));
    expect(r.comment).toBe('crowd');
  });

  it('站在最佳拍照點拍那個景點：多加分，評語揭曉', () => {
    const r = scorePhoto(shot([spot()], { best: ['room'] }));
    expect(r.score).toBe(100);
    expect(keys(shot([spot()], { best: ['room'] }))).toContain('best');
    expect(r.comment).toBe('best');
  });

  it('拍施工中的空地：搶先看工地加分，評語講施工（被切掉也一樣）', () => {
    const lot = spot({ id: 'lot' });
    expect(keys(shot([lot]))).toContain('wip');
    expect(scorePhoto(shot([lot])).score).toBe(100);
    expect(scorePhoto(shot([lot])).comment).toBe('wip');
    expect(scorePhoto(shot([spot({ id: 'lot', cut: 0.2 })])).comment).toBe('wip');
    // 空地只是背景小小的配角：不算
    expect(keys(shot([spot(), spot({ id: 'lot', area: 0.02, x: 0.9 })]))).not.toContain('wip');
  });

  it('拍公布欄：停下來看公告加分，評語講公告', () => {
    const board = spot({ id: 'board' });
    expect(keys(shot([board]))).toContain('notice');
    expect(scorePhoto(shot([board])).comment).toBe('notice');
    expect(keys(shot([board]))).not.toContain('wip');
  });

  it('主角是小帆船、腳踏車、向日葵、碼頭、躺椅、陽傘：評語講它，不算「全貌」（全貌是拍建築）', () => {
    for (const id of ['boat', 'bike', 'sunflower', 'dock', 'deckchair', 'parasol']) {
      const r = scorePhoto(shot([spot({ kind: 'thing', id })]));
      expect(r.comment).toBe(id);
      expect(r.notes.map((n) => n.key)).not.toContain('whole');
    }
  });

  it('字典裡還沒有評語的東西（模型裡新加的 thing_<名字>）：用通用的評語', () => {
    expect(scorePhoto(shot([spot({ kind: 'thing', id: 'mailbox' })])).comment).toBe('thing');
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

  describe('風景照', () => {
    const none = { sea: 0, sky: 0, grass: 0, clouds: 0, trees: 0, flowers: 0, lamps: 0 };

    it('沒有主角但拍到一大片海：當風景照，評語講海', () => {
      const r = scorePhoto(shot([], { scenery: { ...none, sea: 0.5, sky: 0.5 } }));
      expect(r.comment).toBe('sea');
      expect(r.main).toBeNull();
      expect(r.score).toBeGreaterThan(scorePhoto(shot([])).score);
    });

    it('近的、小的東西優先：花比後面的海先講', () => {
      expect(scorePhoto(shot([], { scenery: { ...none, sea: 0.5, flowers: 30 } })).comment).toBe(
        'flowers',
      );
      expect(scorePhoto(shot([], { scenery: { ...none, lamps: 1, grass: 0.6 } })).comment).toBe(
        'lamps',
      );
      expect(scorePhoto(shot([], { scenery: { ...none, trees: 0.4, flowers: 20 } })).comment).toBe(
        'trees',
      );
      expect(scorePhoto(shot([], { scenery: { ...none, clouds: 0.1, sky: 0.9 } })).comment).toBe(
        'clouds',
      );
      expect(scorePhoto(shot([], { scenery: { ...none, grass: 0.6 } })).comment).toBe('grass');
    });

    it('遠方的景點小到看不見，畫面是一片海：還是風景照', () => {
      const r = scorePhoto(shot([spot({ area: 0.008 })], { scenery: { ...none, sea: 0.6 } }));
      expect(r.comment).toBe('sea');
      expect(r.main).toBeNull();
    });

    it('有好好拍到景點：風景不搶戲', () => {
      expect(scorePhoto(shot([spot()], { scenery: { ...none, sea: 0.5 } })).comment).toBe('whole');
    });

    it('風景都太少：還是什麼都沒拍到', () => {
      expect(scorePhoto(shot([], { scenery: { ...none, sky: 1 } })).comment).toBe('nothing');
    });
  });
});
