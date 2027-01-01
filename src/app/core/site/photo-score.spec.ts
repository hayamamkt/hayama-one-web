import {
  type PhotoFacts,
  pickLine,
  scorePhoto,
  starsOf,
  type Subject,
  withSun,
} from './photo-score';
import { stampOf } from './stamp';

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
  it('自拍：自己被切到、塞滿畫面都不扣，多一條自拍；後面還有景點是合照，評語講合照', () => {
    const me = spot({ kind: 'me', id: undefined, area: 0.5, cut: 0.4, x: 0.5, y: 0.6 });
    const alone = scorePhoto(shot([me]));
    expect(alone.main?.kind).toBe('me');
    expect(alone.notes.map((n) => n.key)).toContain('selfie');
    expect(alone.notes.map((n) => n.key)).not.toContain('cut');
    expect(alone.notes.map((n) => n.key)).not.toContain('huge');
    expect(alone.comment).toBe('selfie');
    const together = scorePhoto(shot([me, spot({ area: 0.08, x: 0.8, y: 0.3 })]));
    expect(together.main?.kind).toBe('me');
    expect(together.notes.map((n) => n.key)).toContain('twoShot');
    expect(together.comment).toBe('selfieWith');
    expect(together.score).toBeGreaterThan(alone.score);
  });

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

  it('作品陳列館：拍到有專屬的話題', () => {
    const museum = spot({ id: 'works' });
    expect(keys(shot([museum]))).toContain('museum');
    expect(scorePhoto(shot([museum])).comment).toBe('museum');
  });

  it('主角是小帆船、腳踏車、向日葵、碼頭、躺椅、陽傘：評語講它，不算「全貌」（全貌是拍建築）', () => {
    for (const id of ['boat', 'bike', 'sunflower', 'dock', 'deckchair', 'parasol']) {
      const r = scorePhoto(shot([spot({ kind: 'thing', id })]));
      expect(r.comment).toBe(id);
      expect(r.notes.map((n) => n.key)).not.toContain('whole');
    }
  });

  it('主角是石頭怪、小樹精、龍、龍的窩：評語講牠自己，不用通用的那組', () => {
    for (const id of [
      'rock_monster',
      'treant',
      'goblin',
      'bone_pile',
      'burrow',
      'bone_sacks',
      'sigiroll_dragon',
      'dragon_small',
      'dragon_big',
      'dragon_huge',
      'dragon_lost',
      'sigiroll_nest',
    ]) {
      expect(scorePhoto(shot([spot({ kind: 'thing', id })])).comment).toBe(id);
    }
  });

  it('跟著龍飛的時候拍：加分，往下拍不算拍地板；評語講龍、抓魚，或空拍', () => {
    const dragon = (id: string) => shot([spot({ kind: 'thing', id })], { aloft: true });
    expect(keys(shot([spot()], { aloft: true, pitch: -60 }))).toContain('aloft');
    expect(keys(shot([spot()], { aloft: true, pitch: -60 }))).not.toContain('ground');
    expect(scorePhoto(shot([spot()], { aloft: true })).comment).toBe('aloft');
    expect(scorePhoto(dragon('sigiroll_dragon')).comment).toBe('dragonRide');
    expect(scorePhoto(dragon('dragon_big')).comment).toBe('dragon_big');
  });

  it('主角是大噗溜王：有自己的評語，也照樣算史萊姆（稀有印章）', () => {
    const king = spot({ kind: 'slime', id: 'slime_king' });
    const r = scorePhoto(shot([king], { rush: true }));
    expect(r.comment).toBe('slime_king');
    expect(r.cast[0].id).toBe('slime_king');
    expect(keys(shot([king], { rush: true }))).toEqual(
      expect.arrayContaining(['slimeStar', 'rush']),
    );
  });

  it('大噗溜王帶著一排史萊姆：主角還是王，不會被跟班搶走', () => {
    const king = spot({ kind: 'slime', id: 'slime_king', area: 0.1 });
    const train = [0.3, 0.4, 0.5, 0.6, 0.7].map((x) =>
      spot({ kind: 'slime', id: undefined, area: 0.05, x }),
    );
    const r = scorePhoto(shot([king, ...train]));
    expect(r.comment).toBe('slime_king');
    expect(r.cast.slice(0, 2)).toEqual([
      { id: 'slime_king', n: 1 },
      { id: 'slime', n: 5 },
    ]);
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
    it('沒有主角但拍到一大片海：當風景照，評語講海', () => {
      const r = scorePhoto(shot([], { scenery: { sea: 0.5, sky: 0.5 } }));
      expect(r.comment).toBe('sea');
      expect(r.main).toBeNull();
      expect(r.score).toBeGreaterThan(scorePhoto(shot([])).score);
    });

    it('好幾種都夠多：講最突出的那種（細的、小的東西門檻低）', () => {
      expect(scorePhoto(shot([], { scenery: { sea: 0.5, flowers: 0.1 } })).comment).toBe('flowers');
      expect(scorePhoto(shot([], { scenery: { lamps: 0.03, grass: 0.6 } })).comment).toBe('lamps');
      expect(scorePhoto(shot([], { scenery: { trees: 0.7, flowers: 0.04 } })).comment).toBe(
        'trees',
      );
      expect(scorePhoto(shot([], { scenery: { clouds: 0.1, sky: 0.9 } })).comment).toBe('clouds');
      expect(scorePhoto(shot([], { scenery: { grass: 0.6 } })).comment).toBe('grass');
    });

    it('石頭、沙灘、小路、樓梯也認得', () => {
      expect(scorePhoto(shot([], { scenery: { rocks: 0.2, sea: 0.3 } })).comment).toBe('rocks');
      expect(scorePhoto(shot([], { scenery: { beach: 0.5, sea: 0.3 } })).comment).toBe('beach');
      expect(scorePhoto(shot([], { scenery: { road: 0.5, grass: 0.3 } })).comment).toBe('road');
      expect(scorePhoto(shot([], { scenery: { stairs: 0.15, grass: 0.4 } })).comment).toBe(
        'stairs',
      );
    });

    it('遠方的景點小到看不見，畫面是一片海：還是風景照', () => {
      const r = scorePhoto(shot([spot({ area: 0.008 })], { scenery: { sea: 0.6 } }));
      expect(r.comment).toBe('sea');
      expect(r.main).toBeNull();
    });

    it('有好好拍到景點：風景不搶戲', () => {
      expect(scorePhoto(shot([spot()], { scenery: { sea: 0.5 } })).comment).toBe('whole');
    });

    it('風景都太少：還是什麼都沒拍到', () => {
      expect(scorePhoto(shot([], { scenery: { sky: 1 } })).comment).toBe('nothing');
    });
  });
});

describe('誰是主角', () => {
  const thing = (id: string, over: Partial<Subject> = {}): Subject => ({
    kind: 'thing',
    id,
    area: 0.03,
    cut: 0,
    x: 0.5,
    y: 0.5,
    visible: 1,
    ...over,
  });

  it('擺在正中間的腳踏車，不會被旁邊切掉一半、比較大的向日葵搶走', () => {
    const r = scorePhoto(
      shot([
        thing('bike', { core: 1 }),
        thing('sunflower', { area: 0.047, cut: 0.2, x: 0.1, core: 0.1, visible: 0.93 }),
      ]),
    );
    expect(r.main?.id).toBe('bike');
    expect(r.comment).toBe('bike');
  });

  it('一片向日葵合起來算一個主角，不會被後面切掉的房子搶走', () => {
    const flowers = [0.3, 0.4, 0.5, 0.6, 0.7].map((x) =>
      thing('sunflower', { area: 0.02, x, core: 0.9 }),
    );
    const room = spot({ area: 0.3, cut: 0.7, visible: 0.6, x: 0.2, core: 0.3 });
    const r = scorePhoto(shot([room, ...flowers]));
    expect(r.main?.id).toBe('sunflower');
    expect(r.main?.n).toBe(5);
    expect(r.main?.area).toBeCloseTo(0.1);
    expect(r.cast[0]).toEqual({ id: 'sunflower', n: 5 });
  });

  it('一朵朵小到不算拍到，合起來的一片還是算', () => {
    const tiny = [0.4, 0.5, 0.6].map((x) => thing('sunflower', { area: 0.002, x }));
    expect(scorePhoto(shot(tiny)).main?.n).toBe(3);
  });

  it('一群史萊姆：主角是一群，數得出幾隻', () => {
    const slimes: Subject[] = [0.3, 0.5, 0.7].map((x) => ({
      kind: 'slime',
      area: 0.03,
      cut: 0,
      x,
      y: 0.6,
      visible: 1,
    }));
    const r = scorePhoto(shot(slimes));
    expect(r.main?.kind).toBe('slime');
    expect(r.cast[0]).toEqual({ id: 'slime', n: 3 });
    expect(r.notes.map((n) => n.key)).toContain('slimeStar');
  });
});

describe('入鏡清單、混搭', () => {
  const slime: Subject = { kind: 'slime', area: 0.02, cut: 0, x: 0.7, y: 0.6, visible: 1 };

  it('主角排第一，再來是其他東西，最後是風景；大片背景也列', () => {
    const r = scorePhoto(shot([spot(), slime], { scenery: { trees: 0.3, sea: 0.2, sky: 0.3 } }));
    expect(r.cast.map((m) => m.id)).toEqual(['room', 'slime', 'trees', 'sea']);
  });

  it('太少的風景不列，天空不列', () => {
    const r = scorePhoto(shot([spot()], { scenery: { trees: 0.05, sky: 0.9 } }));
    expect(r.cast.map((m) => m.id)).toEqual(['room']);
  });

  it('史萊姆＋樹＋兩棟建築：混搭加分，評語講混搭', () => {
    const r = scorePhoto(
      shot([spot(), spot({ id: 'plaza', area: 0.05, x: 0.8, core: 0 }), { ...slime, core: 1 }], {
        scenery: { trees: 0.3 },
      }),
    );
    expect(r.notes.map((n) => n.key)).toContain('mix');
    expect(r.comment).toBe('mix');
    // 東西照搶戲程度排（正中間的史萊姆比角落的廣場前面），風景墊後
    expect(r.cast.map((m) => m.id)).toEqual(['room', 'slime', 'plaza', 'trees']);
  });

  it('只有一樣東西加一堆背景：不算混搭', () => {
    const r = scorePhoto(shot([spot()], { scenery: { trees: 0.4, flowers: 0.1, sea: 0.4 } }));
    expect(r.notes.map((n) => n.key)).not.toContain('mix');
  });

  it('兩樣東西只有海、草地當背景：不算混搭', () => {
    const r = scorePhoto(shot([spot(), slime], { scenery: { sea: 0.5, grass: 0.5 } }));
    expect(r.notes.map((n) => n.key)).not.toContain('mix');
  });
});

describe('夕陽、日出', () => {
  const evening = { sky: 0.4, clouds: 0.05, sea: 0.4 };

  it('朝著太陽拍才算；只拍天空和海是風景照，評語講夕陽，分數比一般風景高', () => {
    expect(withSun(evening, 'sunset', 90).sunset).toBeUndefined();
    const scenery = withSun(evening, 'sunset', 10);
    const r = scorePhoto(shot([], { scenery, sun: 10 }));
    expect(r.comment).toBe('sunset');
    expect(r.cast[0].id).toBe('sunset');
    expect(r.notes.map((n) => n.key)).not.toContain('backlit');
    expect(r.score).toBeGreaterThan(scorePhoto(shot([], { scenery: evening })).score);
    expect(stampOf(r.notes)).toBe('sunset');
  });

  it('建築後面是日出：主角還是建築，多加分，評語講日出', () => {
    const scenery = withSun(evening, 'sunrise', 20);
    const r = scorePhoto(shot([spot({ cut: 0.2 })], { scenery, sun: 20 }));
    expect(r.main?.id).toBe('room');
    expect(r.comment).toBe('sunrise');
    expect(stampOf(r.notes)).toBe('sunrise');
  });

  it('東西當主角時照樣講那個東西；天空只露一點點不算', () => {
    const boat = spot({ kind: 'thing', id: 'boat' });
    const scenery = withSun(evening, 'sunset', 20);
    expect(scorePhoto(shot([boat], { scenery, sun: 20 })).comment).toBe('boat');
    const peek = withSun({ sky: 0.05 }, 'sunset', 20);
    expect(stampOf(scorePhoto(shot([boat], { scenery: peek })).notes)).toBeNull();
  });

  describe('蟲', () => {
    const bug = (id: string, over: Partial<Subject> = {}) =>
      spot({ kind: 'thing', id, area: 0.016, x: 0.5, y: 0.5, core: 1, ...over });
    const house = spot({ area: 0.7, cut: 0.3, x: 0.5, y: 0.5, core: 0.12 });

    it('對準一隻小小的蝴蝶，後面整棟房子也搶不走主角，大小也算剛好', () => {
      const r = scorePhoto(shot([house, bug('butterfly')]));
      expect(r.main?.id).toBe('butterfly');
      expect(r.comment).toBe('butterfly');
      expect(r.notes.map((n) => n.key)).toEqual(expect.arrayContaining(['size', 'sneak']));
    });

    it('本來就在拍房子，角落飛過一隻蝴蝶不會變成主角，但列進入鏡清單', () => {
      const r = scorePhoto(shot([spot(), bug('butterfly', { area: 0.004, x: 0.9, core: 0 })]));
      expect(r.main?.id).toBe('room');
      expect(r.cast.map((m) => m.id)).toContain('butterfly');
    });

    it('拍向日葵的時候，旁邊的蜜蜂不搶戲；拉近對準蜜蜂才換牠當主角', () => {
      const flower = bug('sunflower', { area: 0.2, core: 0.7 });
      expect(scorePhoto(shot([flower, bug('bee', { area: 0.003 })])).main?.id).toBe('sunflower');
      expect(scorePhoto(shot([flower, bug('bee', { area: 0.02 })])).main?.id).toBe('bee');
    });

    it('蝴蝶被嚇跑：評語講牠飛走了，沒有「沒嚇到牠」的加分', () => {
      const r = scorePhoto(shot([bug('butterfly_away')]));
      expect(r.comment).toBe('butterfly_away');
      expect(r.notes.map((n) => n.key)).not.toContain('sneak');
      expect(r.score).toBeLessThan(scorePhoto(shot([bug('butterfly')])).score);
    });

    it('螢火蟲亮的那一刻拍才加分', () => {
      const dark = scorePhoto(shot([bug('firefly'), bug('firefly')]));
      const lit = scorePhoto(shot([bug('firefly', { lit: true }), bug('firefly', { lit: true })]));
      expect(lit.notes.map((n) => n.key)).toContain('glow');
      expect(dark.notes.map((n) => n.key)).not.toContain('glow');
      expect(lit.score).toBeGreaterThan(dark.score);
    });

    it('獨角仙蓋印章，旁邊圍著螢火蟲也一樣是主角；史萊姆大量發生的印章優先', () => {
      const beetle = bug('beetle');
      const flies = Array.from({ length: 6 }, () => bug('firefly', { area: 0.006, lit: true }));
      const r = scorePhoto(shot([beetle, ...flies]));
      expect(r.main?.id).toBe('beetle');
      expect(stampOf(r.notes)).toBe('beetle');
      const slime = spot({ kind: 'slime', id: undefined });
      expect(stampOf(scorePhoto(shot([beetle, slime], { rush: true })).notes)).toBe('slimeRush');
    });

    it('一群螢火蟲散在樹林裡，主角還是螢火蟲，不是風景照', () => {
      const flies = [0.1, 0.4, 0.6, 0.9].map((x) => bug('firefly', { area: 0.0015, x, core: 0 }));
      const facts = shot(flies, { scenery: { trees: 0.5 } });
      expect(scorePhoto(facts).main?.id).toBe('firefly');
      const one = shot(flies.slice(0, 1), { scenery: { trees: 0.5 } });
      expect(scorePhoto(one).comment).toBe('trees');
    });

    it('遠到只剩一個點就不算拍到', () => {
      expect(scorePhoto(shot([bug('bee', { area: 0.0008 })])).main).toBeNull();
    });
  });
});
