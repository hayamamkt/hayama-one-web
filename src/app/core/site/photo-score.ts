/**
 * 照片評分：按快門那一刻，3D 場景量好「畫面裡有什麼、在哪、多大、有沒有被擋住」，交給這裡打分數。
 * 這裡是純函式，不碰 Three.js，也不碰畫面，同樣的輸入一定是同樣的分數（測試靠這個）。
 *
 * 分數 0～100，由一條條「評語」加減出來（notes），畫面一條條列出來，讓人知道為什麼得這個分數：
 * - 有主角：最上鏡的那個東西（景點、史萊姆、寶箱怪）。什麼都沒拍到，分數就很低
 * - 主角大小：太小找不到、太大被切掉都扣分；建築整棟都在照片裡（全貌）加分
 * - 構圖：主角落在三分線的交點最加分，正中間也還可以
 * - 被樹、牆擋住扣分；抬頭拍天空、低頭拍地板扣分；對著太陽拍（逆光）扣分
 * - 史萊姆亂入、一次拍到好幾個景點加分；拍到寶箱怪大加分
 * - 沒有主角（或主角小到看不見）但拍到一片海、樹、花、雲、路燈、草地：當風景照，評語講風景
 * 最後挑一句評語（comment），在字典的 ride.score.comments 裡，一種情況有好幾句，用 seed 挑一句。
 */

/**
 * 畫面裡可能出現的東西：景點、史萊姆、寶箱（還沒跳出來）、寶箱怪（跳出來了），
 * 還有島上的東西（thing：小帆船、腳踏車、向日葵、碼頭、躺椅、陽傘，和模型裡取名 thing_<名字> 的東西）
 */
export type SubjectKind = 'spot' | 'slime' | 'chest' | 'mimic' | 'thing';

/** 有自己評語的東西（Subject.id） */
/**
 * 有自己評語的東西（字典裡有它的名字和評語）。其他東西（模型裡新加的 thing_<名字>）
 * 一樣會被認出來當主角，評語先用通用的那組（'thing'），名字顯示「沒見過的東西」
 */
export const THINGS = ['boat', 'bike', 'sunflower', 'dock', 'deckchair', 'parasol'] as const;
export type Thing = (typeof THINGS)[number];

/** 一個入鏡的東西（座標都以照片為準，左上 0、右下 1） */
export interface Subject {
  kind: SubjectKind;
  /** 景點、東西的 id（史萊姆、寶箱怪沒有） */
  id?: string;
  /** 看得到的部分佔照片面積的比例（0～1） */
  area: number;
  /** 有多少比例跑到照片外面（0 是整個在照片裡） */
  cut: number;
  /** 看得到的部分的中心 */
  x: number;
  y: number;
  /** 沒被擋住的比例（0～1） */
  visible: number;
}

/**
 * 照片裡的風景：sea、sky、grass、clouds 是佔照片的比例（0～1），trees 是樹冠蓋住多少（0～1），
 * flowers 是近處拍到幾朵花，lamps 是近處拍到幾根路燈
 */
export interface Scenery {
  sea: number;
  sky: number;
  grass: number;
  clouds: number;
  trees: number;
  flowers: number;
  lamps: number;
}

/** 風景照拍的是什麼（評語跟著講） */
/** 景點自己的話題：施工中、公布欄 */
export type SpotTalk = 'wip' | 'notice';

export type View = 'flowers' | 'lamps' | 'trees' | 'sea' | 'clouds' | 'grass';

export interface PhotoFacts {
  subjects: Subject[];
  /** 照片裡的風景（沒量就是沒有，只看主角） */
  scenery?: Scenery;
  /** 鏡頭抬頭（正）或低頭（負）幾度 */
  pitch: number;
  /** 鏡頭的方向跟太陽差幾度（0 是正對著太陽） */
  sun: number;
  /** 站在哪些景點的最佳拍照點附近（景點的 id；不告訴玩家，拍到才揭曉） */
  best?: string[];
  /** 史萊姆大量發生中 */
  rush?: boolean;
}

/** 一條評語：哪一種、加減幾分 */
export interface Note {
  key: NoteKey;
  points: number;
}

export type NoteKey =
  | 'subject'
  | 'nothing'
  | 'tiny'
  | 'small'
  | 'size'
  | 'huge'
  | 'whole'
  | 'cut'
  | 'thirds'
  | 'center'
  | 'offbeat'
  | 'blocked'
  | 'sky'
  | 'ground'
  | 'backlit'
  | 'cameo'
  | 'slimeStar'
  | 'crowd'
  | 'best'
  | 'rush'
  | 'mimic'
  | SpotTalk
  | View;

/** 評語的種類（字典裡每種有好幾句） */
export type CommentKey =
  | 'mimic'
  | Thing
  | 'thing'
  | View
  | 'nothing'
  | 'tiny'
  | SpotTalk
  | 'blocked'
  | 'cut'
  | 'backlit'
  | 'tilt'
  | 'best'
  | 'whole'
  | 'crowd'
  | 'cameo'
  | 'great'
  | 'good'
  | 'meh';

export interface PhotoScore {
  score: number;
  /** 0～5 顆星 */
  stars: number;
  notes: Note[];
  /** 主角（沒拍到東西是 null） */
  main: Subject | null;
  comment: CommentKey;
}

/** 看得到的面積比這個小，就當作沒拍到（遠方的一個點不算） */
const SEEN = 0.004;
/** 主角太小、剛好、太大的界線（佔照片面積的比例） */
const TINY = 0.015;
const GOOD_MIN = 0.06;
const GOOD_MAX = 0.4;
const HUGE = 0.65;
/** 被切掉多少以內還算整個在照片裡（全貌）；超過 CUT 開始扣分 */
const WHOLE = 0.02;
const CUT = 0.06;
/**
 * 風景照：哪種風景要多少才算拍到（照順序挑第一個：近的東西優先，大片的海、天空墊後）。
 * 樹排在花前面：草地上到處是小花，拍樹林時腳邊總會有幾朵
 */
const VIEWS: [View, (s: Scenery) => boolean][] = [
  ['trees', (s) => s.trees >= 0.25],
  ['flowers', (s) => s.flowers >= 12],
  ['lamps', (s) => s.lamps >= 1],
  ['sea', (s) => s.sea >= 0.3],
  ['clouds', (s) => s.clouds >= 0.03],
  ['grass', (s) => s.grass >= 0.35],
];
/** 風景照的分數（比好好拍景點低，但比什麼都沒拍到好） */
const VIEW_POINTS = 30;

/** 主角離三分點、正中間多近算對準（照片對角線的比例） */
const AIM = 0.09;
const THIRDS: [number, number][] = [
  [1 / 3, 1 / 3],
  [2 / 3, 1 / 3],
  [1 / 3, 2 / 3],
  [2 / 3, 2 / 3],
];
const DIAG = Math.hypot(1, 1);

/**
 * 有自己話題的景點：拍到它當主角時多一條加分，評語也講它
 * （施工中的空地：搶先看工地；公布欄：停下來看公告）
 */
const SPOT_TALK: Record<string, SpotTalk> = { lot: 'wip', board: 'notice' };
const TALKS = new Set<NoteKey>(Object.values(SPOT_TALK));

/** 各種東西有多上鏡：同樣大小時誰當主角（寶箱怪最搶戲） */
const STAR_POWER: Record<SubjectKind, number> = {
  mimic: 3,
  chest: 1.2,
  spot: 1,
  thing: 1,
  slime: 0.8,
};

export function scorePhoto(facts: PhotoFacts): PhotoScore {
  const seen = facts.subjects.filter((s) => s.area * s.visible >= SEEN);
  const biggest = seen.reduce<Subject | null>(
    (best, s) => (!best || presence(s) > presence(best) ? s : best),
    null,
  );
  // 主角小到看不見、旁邊卻有一大片風景：這是一張風景照
  const view = facts.scenery ? viewOf(facts.scenery) : null;
  const main = view && (!biggest || biggest.area < TINY) ? null : biggest;
  const notes: Note[] = [];
  const add = (key: NoteKey, points: number) => notes.push({ key, points: Math.round(points) });

  if (!main) {
    if (view) add(view, VIEW_POINTS);
    else add('nothing', 15);
  } else {
    add('subject', 40);
    // 大小
    if (main.area < TINY) add('tiny', 0);
    else if (main.area < GOOD_MIN) add('small', 8 + (17 * (main.area - TINY)) / (GOOD_MIN - TINY));
    else if (main.area <= GOOD_MAX) add('size', 25);
    else if (main.area <= HUGE) add('size', 18);
    else add('huge', 8);
    // 建築整棟都在照片裡（全貌）加分；切掉一塊就扣，切越多扣越多
    if (main.cut <= WHOLE && main.kind === 'spot') add('whole', 10);
    else if (main.cut > CUT) add('cut', -Math.min(25, 8 + main.cut * 40));
    // 構圖
    const third = Math.min(...THIRDS.map(([x, y]) => Math.hypot(main.x - x, main.y - y))) / DIAG;
    const center = Math.hypot(main.x - 0.5, main.y - 0.5) / DIAG;
    if (third < AIM) add('thirds', 20);
    else if (center < AIM) add('center', 12);
    else add('offbeat', Math.max(0, 12 - 40 * (Math.min(third, center) - AIM)));
    // 被擋住
    if (main.visible < 0.65) add('blocked', -(1 - main.visible) * 30);
    // 站在這個景點的最佳拍照點拍它
    if (main.kind === 'spot' && main.id && facts.best?.includes(main.id)) add('best', 10);
    // 景點自己的話題
    const talk = main.kind === 'spot' && main.id ? SPOT_TALK[main.id] : undefined;
    if (talk) add(talk, 5);
  }

  // 角度、光線
  if (facts.pitch > 35) add('sky', -10);
  else if (facts.pitch < -40) add('ground', -10);
  if (facts.sun < 30) add('backlit', -10);

  // 加分：史萊姆、好幾個景點、寶箱怪
  const slimes = seen.filter((s) => s.kind === 'slime');
  if (main?.kind === 'slime') add('slimeStar', 8);
  else if (slimes.length) add('cameo', 8);
  if (seen.filter((s) => s.kind === 'spot').length >= 2) add('crowd', 6);
  if (seen.some((s) => s.kind === 'mimic')) add('mimic', 25);
  // 大量發生時拍到史萊姆：稀有印章
  if (facts.rush && slimes.length) add('rush', 10);

  const total = notes.reduce((n, note) => n + note.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(total)));
  return { score, stars: starsOf(score), notes, main, comment: pickComment(notes, score, main) };
}

/** 0～100 分換成 0～5 顆星 */
export const starsOf = (score: number): number => Math.max(0, Math.min(5, Math.ceil(score / 20)));

/** 誰比較搶戲：看得到的大小 × 上鏡程度 */
function presence(s: Subject): number {
  return s.area * s.visible * (1 - s.cut * 0.5) * STAR_POWER[s.kind];
}

/** 這張風景照拍的是什麼；都不夠多就是 null */
function viewOf(s: Scenery): View | null {
  return VIEWS.find(([, enough]) => enough(s))?.[0] ?? null;
}

/**
 * 照最值得講的事挑評語：
 * 寶箱怪 > 風景照 > 沒拍到 > 太小 > 景點自己的話題（施工中、公布欄） > 主角是哪種東西（帆船、腳踏車、向日葵、碼頭） > 其他毛病 > 最佳拍照點 > 全貌 > 好幾棟一起 > 史萊姆亂入 > 照分數講好話
 */
function pickComment(notes: Note[], score: number, main: Subject | null): CommentKey {
  const has = (key: NoteKey) => notes.some((n) => n.key === key);
  if (has('mimic')) return 'mimic';
  const view = VIEWS.find(([key]) => has(key));
  if (view) return view[0];
  if (has('nothing')) return 'nothing';
  if (has('tiny')) return 'tiny';
  const talk = notes.find((n) => TALKS.has(n.key));
  if (talk) return talk.key as SpotTalk;
  if (main?.kind === 'thing') return isThing(main.id) ? main.id : 'thing';
  if (has('blocked')) return 'blocked';
  if (has('cut')) return 'cut';
  if (has('backlit')) return 'backlit';
  if (has('sky') || has('ground')) return 'tilt';
  if (has('best')) return 'best';
  if (has('whole')) return 'whole';
  if (has('crowd')) return 'crowd';
  if (has('cameo') || has('slimeStar')) return 'cameo';
  if (score >= 85) return 'great';
  if (score >= 60) return 'good';
  return 'meh';
}

/** 是不是有自己評語的東西 */
export function isThing(id: string | undefined): id is Thing {
  return (THINGS as readonly (string | undefined)[]).includes(id);
}

/** 從好幾句評語挑一句：同一張照片（同一個 seed）每次都挑到同一句 */
export function pickLine<T>(lines: readonly T[], seed: number): T {
  const i = Math.abs(Math.floor(seed)) % lines.length;
  return lines[i];
}
