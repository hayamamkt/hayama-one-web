/**
 * 照片評分：按快門那一刻，3D 場景量好「畫面裡有什麼、在哪、多大、有沒有被擋住」，交給這裡打分數。
 * 這裡是純函式，不碰 Three.js，也不碰畫面，同樣的輸入一定是同樣的分數（測試靠這個）。
 *
 * 分數 0～100，由一條條「評語」加減出來（notes），畫面一條條列出來，讓人知道為什麼得這個分數：
 * - 有主角：最上鏡的那個東西（景點、史萊姆、寶箱怪）。什麼都沒拍到，分數就很低
 * - 主角大小：太小找不到、太大被切掉都扣分
 * - 構圖：主角落在三分線的交點最加分，正中間也還可以
 * - 被樹、牆擋住扣分；抬頭拍天空、低頭拍地板扣分；對著太陽拍（逆光）扣分
 * - 史萊姆亂入、一次拍到好幾個景點加分；拍到寶箱怪大加分
 * 最後挑一句評語（comment），在字典的 ride.score.comments 裡，一種情況有好幾句，用 seed 挑一句。
 */

/** 畫面裡可能出現的東西：景點、史萊姆、寶箱（還沒跳出來）、寶箱怪（跳出來了） */
export type SubjectKind = 'spot' | 'slime' | 'chest' | 'mimic';

/** 一個入鏡的東西（座標都以照片為準，左上 0、右下 1） */
export interface Subject {
  kind: SubjectKind;
  /** 景點的 id（史萊姆、寶箱怪沒有） */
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

export interface PhotoFacts {
  subjects: Subject[];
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
  | 'mimic';

/** 評語的種類（字典裡每種有好幾句） */
export type CommentKey =
  | 'mimic'
  | 'nothing'
  | 'tiny'
  | 'blocked'
  | 'cut'
  | 'backlit'
  | 'tilt'
  | 'best'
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
/** 主角離三分點、正中間多近算對準（照片對角線的比例） */
const AIM = 0.09;
const THIRDS: [number, number][] = [
  [1 / 3, 1 / 3],
  [2 / 3, 1 / 3],
  [1 / 3, 2 / 3],
  [2 / 3, 2 / 3],
];
const DIAG = Math.hypot(1, 1);

/** 各種東西有多上鏡：同樣大小時誰當主角（寶箱怪最搶戲） */
const STAR_POWER: Record<SubjectKind, number> = { mimic: 3, chest: 1.2, spot: 1, slime: 0.8 };

export function scorePhoto(facts: PhotoFacts): PhotoScore {
  const seen = facts.subjects.filter((s) => s.area * s.visible >= SEEN);
  const main = seen.reduce<Subject | null>(
    (best, s) => (!best || presence(s) > presence(best) ? s : best),
    null,
  );
  const notes: Note[] = [];
  const add = (key: NoteKey, points: number) => notes.push({ key, points: Math.round(points) });

  if (!main) {
    add('nothing', 15);
  } else {
    add('subject', 40);
    // 大小
    if (main.area < TINY) add('tiny', 0);
    else if (main.area < GOOD_MIN) add('small', 8 + (17 * (main.area - TINY)) / (GOOD_MIN - TINY));
    else if (main.area <= GOOD_MAX) add('size', 25);
    else if (main.area <= HUGE) add('size', 18);
    else add('huge', 8);
    if (main.cut > 0.25) add('cut', -Math.min(20, main.cut * 30));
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
  return { score, stars: starsOf(score), notes, main, comment: pickComment(notes, score) };
}

/** 0～100 分換成 0～5 顆星 */
export const starsOf = (score: number): number => Math.max(0, Math.min(5, Math.ceil(score / 20)));

/** 誰比較搶戲：看得到的大小 × 上鏡程度 */
function presence(s: Subject): number {
  return s.area * s.visible * (1 - s.cut * 0.5) * STAR_POWER[s.kind];
}

/** 照最值得講的事挑評語：寶箱怪 > 沒拍到 > 各種毛病 > 最佳拍照點 > 史萊姆亂入 > 照分數講好話 */
function pickComment(notes: Note[], score: number): CommentKey {
  const has = (key: NoteKey) => notes.some((n) => n.key === key);
  if (has('mimic')) return 'mimic';
  if (has('nothing')) return 'nothing';
  if (has('tiny')) return 'tiny';
  if (has('blocked')) return 'blocked';
  if (has('cut')) return 'cut';
  if (has('backlit')) return 'backlit';
  if (has('sky') || has('ground')) return 'tilt';
  if (has('best')) return 'best';
  if (has('cameo') || has('slimeStar')) return 'cameo';
  if (score >= 85) return 'great';
  if (score >= 60) return 'good';
  return 'meh';
}

/** 從好幾句評語挑一句：同一張照片（同一個 seed）每次都挑到同一句 */
export function pickLine<T>(lines: readonly T[], seed: number): T {
  const i = Math.abs(Math.floor(seed)) % lines.length;
  return lines[i];
}
