/**
 * 照片評分：按快門那一刻，3D 場景量好「畫面裡有什麼、在哪、多大、有沒有被擋住」，交給這裡打分數。
 * 這裡是純函式，不碰 Three.js，也不碰畫面，同樣的輸入一定是同樣的分數（測試靠這個）。
 *
 * 分數 0～100，由一條條「評語」加減出來（notes），畫面一條條列出來，讓人知道為什麼得這個分數：
 * - 有主角：最上鏡的那個東西（景點、史萊姆、寶箱怪）。什麼都沒拍到，分數就很低
 * - 主角大小：太小找不到、太大被切掉都扣分；建築整棟都在照片裡（全貌）加分
 * - 構圖：主角落在三分線的交點最加分，正中間也還可以
 * - 被樹、牆擋住扣分；抬頭拍天空、低頭拍地板扣分；對著太陽拍（逆光）扣分
 * - 史萊姆亂入、一次拍到好幾個景點加分；好幾種東西混在一起（混搭）加分；拍到寶箱怪大加分
 * - 跟著龍飛的時候拍（aloft）：加分，不扣低頭拍地板；評語講龍或空拍
 * - 自拍：騎士自己（me）當主角，被照片切到、塞滿畫面都不扣；後面還有景點、東西一起入鏡是合照，再加分
 * - 沒有主角（或主角小到看不見）但拍到一片海、樹、花、雲、石頭、沙灘、路、樓梯、路燈、草地：當風景照，評語講風景
 *
 * 誰是主角：看得到的大小，再看玩家把誰擺在照片中間（core）——旁邊被切一半的東西再大，也搶不走正中間那台腳踏車。
 * 同一種東西（一片向日葵、一群史萊姆）合起來算一個主角，不會被後面的房子搶走。
 *
 * 入鏡清單（cast）：照片裡認得出來的每一樣東西，主角排第一，評分卡上列出來；混搭的評語也是照它講。
 * 最後挑一句評語（comment），在字典的 ride.score.comments 裡，一種情況有好幾句，用 seed 挑一句。
 */

/**
 * 畫面裡可能出現的東西：景點、史萊姆、寶箱（還沒跳出來）、寶箱怪（跳出來了），
 * 島上的東西（thing：小帆船、腳踏車、向日葵、碼頭、躺椅、陽傘，和模型裡取名 thing_<名字> 的東西），
 * 還有自拍時的騎士自己（me）
 */
export type SubjectKind = 'spot' | 'slime' | 'chest' | 'mimic' | 'thing' | 'me';

/**
 * 有自己評語的東西（字典裡有它的名字和評語）。其他東西（模型裡新加的 thing_<名字>）
 * 一樣會被認出來當主角，評語先用通用的那組（'thing'），名字顯示「沒見過的東西」
 */
export const THINGS = [
  'boat',
  'bike', // 部屋門口，葉山自己那台
  'sunflower', // 葉山的部屋旁邊那一圈
  'sunflower_field', // 向日葵田
  'dock',
  'deckchair',
  'parasol',
  'deadtree',
  'robot',
  'rock_monster',
  'treant',
  'goblin',
  'bone_pile', // 塔底下的魚骨堆
  'burrow', // 哥布林的地道口：塔旁邊、小舖旁邊各一個
  'bone_sacks', // 小舖旁邊那幾包魚骨頭
  'slime_king', // 也是史萊姆（kind 是 slime）：史萊姆的加分、稀有印章都算
  'sigiroll_dragon',
  'dragon_small', // 龍正在吃小魚、抓大魚、扛巨大魚、巨大魚逃走：各有名字和評語（主角是龍，id 看牠現在在做什麼）
  'dragon_big',
  'dragon_huge',
  'dragon_lost',
  'sigiroll_nest',
  'bridge',
  'river',
  'fish', // 河裡的小魚
  'koi', // 河裡那隻金色的大錦鯉
  'dice_fountain',
  'mimic_cave',
  'koko_shop',
  'rental_bikes', // 小舖旁邊兩排借人騎的
  'koko_branch', // 離島的分店
  'charm_rack', // 掛秒數牌的架子
  'dice_stall', // 廣場上沒人顧的骰子攤
  'butterfly',
  'butterfly_away', // 騎太快，蝴蝶全部飛走了
  'bee',
  'dragonfly',
  'firefly',
  'beetle', // 獨角仙：很少見，拍到蓋印章
] as const;
export type Thing = (typeof THINGS)[number];

/** 蟲：本來就很小，大小另外算（BUG_SIZE） */
const BUGS: ReadonlySet<string | undefined> = new Set<Thing>([
  'butterfly',
  'butterfly_away',
  'bee',
  'dragonfly',
  'firefly',
  'beetle',
]);
/** 是不是蟲（東西的 id） */
export const isBug = (id: string | undefined): boolean => BUGS.has(id);

/** 一個入鏡的東西（座標都以照片為準，左上 0、右下 1） */
export interface Subject {
  kind: SubjectKind;
  /** 景點、東西的 id（大噗溜王是 slime_king；一般史萊姆、寶箱怪沒有） */
  id?: string;
  /** 看得到的部分佔照片面積的比例（0～1） */
  area: number;
  /** 有多少比例跑到照片外面（0 是整個在照片裡） */
  cut: number;
  /** 看得到的部分的中心 */
  x: number;
  y: number;
  /** 沒被擋住的比例（0～1）；被同一種東西擋住不算（向日葵擋向日葵） */
  visible: number;
  /** 看得到的部分有多少落在照片中間那格（取景框九宮格的正中間）；沒量就用中心點猜 */
  core?: number;
  /** 同一種東西合起來算時，有幾個（一片向日葵、一群史萊姆） */
  n?: number;
  /** 正在發光（螢火蟲亮的那一刻） */
  lit?: boolean;
}

/**
 * 風景照拍的是什麼（評語跟著講）。照片存著這些字，名字不能改（舊照片要認得）；
 * 排越前面的，一樣「夠多」時越優先講（近的、小的東西先講，大片的背景墊後）
 */
export const VIEWS = [
  'sunset',
  'sunrise',
  'stairs',
  'lamps',
  'flowers',
  'rocks',
  'trees',
  'beach',
  'sea',
  'clouds',
  'road',
  'grass',
] as const;
export type View = (typeof VIEWS)[number];

/** 夕陽、日出：天色對、又朝著太陽拍才有。面積是照片裡的天空和雲 */
export type GoldenView = 'sunset' | 'sunrise';
export const isGolden = (key: string): key is GoldenView => key === 'sunset' || key === 'sunrise';

/** 風景的種類：上面那些，再加天空、建築（建築是景點，不當風景照講） */
export type SceneryKind = View | 'sky' | 'buildings';

/** 照片裡的風景：每一種佔照片面積的比例（0～1），沒有就是 0 */
export type Scenery = Partial<Record<SceneryKind, number>>;

/** 景點自己的話題：施工中、公布欄、作品陳列館 */
export type SpotTalk = 'wip' | 'notice' | 'museum';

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
  /** 跟著龍飛、在天上拍的 */
  aloft?: boolean;
}

/**
 * 入鏡清單的一項：id 是景點的 id、東西的 id（bike、sunflower…）、slime／mimic／chest，或風景（View）；
 * n 是有幾個（史萊姆幾隻、向日葵幾朵；風景都是 1）
 */
export interface CastMember {
  id: string;
  n: number;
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
  | 'mix'
  | 'best'
  | 'rush'
  | 'mimic'
  | 'selfie'
  | 'twoShot'
  | 'sneak'
  | 'glow'
  | 'beetle'
  | 'aloft'
  | SpotTalk
  | View;

/** 評語的種類（字典裡每種有好幾句） */
export type CommentKey =
  | 'mimic'
  | 'selfie'
  | 'selfieWith'
  | 'dragonRide' // 跟著飛的時候拍龍
  | 'aloft' // 跟著飛的時候拍別的：空拍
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
  | 'mix'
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
  /** 主角（沒拍到東西是 null）；同一種好幾個時是合起來的那一個（n 是幾個） */
  main: Subject | null;
  /** 入鏡清單：主角排第一，再來是其他東西，最後是風景 */
  cast: CastMember[];
  /** 照片裡認得出來的全部（入鏡清單只列前幾樣，這裡不漏）：照片書數拍到幾樣 */
  found: string[];
  comment: CommentKey;
}

/** 看得到的面積比這個小，就當作沒拍到（遠方的一個點不算） */
export const SEEN = 0.004;
/** 主角太小、剛好、太大的界線（佔照片面積的比例） */
const TINY = 0.015;
const GOOD_MIN = 0.06;
const GOOD_MAX = 0.4;
const HUGE = 0.65;
interface Sizes {
  seen: number;
  tiny: number;
  good: number;
}
const SIZE: Sizes = { seen: SEEN, tiny: TINY, good: GOOD_MIN };
/** 蟲很小：望遠拉到底、站在路邊，一隻蝴蝶也只佔照片的百分之二左右 */
const BUG_SIZE: Sizes = { seen: 0.0012, tiny: 0.003, good: 0.014 };
const sizesOf = (s: Subject): Sizes => (isBug(s.id) ? BUG_SIZE : SIZE);
const isSeen = (s: Subject): boolean => s.area * s.visible >= sizesOf(s).seen;
/** 被切掉多少以內還算整個在照片裡（全貌）；超過 CUT 開始扣分 */
const WHOLE = 0.02;
const CUT = 0.06;
/**
 * 風景照：每種風景佔照片多少才算拍到它（細的、小的東西門檻低）。
 * 好幾種都夠時，講「超過門檻最多倍」的那種
 */
const ENOUGH: Record<View, number> = {
  sunset: 0.12,
  sunrise: 0.12,
  stairs: 0.05,
  lamps: 0.015,
  flowers: 0.03,
  rocks: 0.06,
  trees: 0.25,
  beach: 0.25,
  sea: 0.3,
  clouds: 0.04,
  road: 0.25,
  grass: 0.4,
};
/** 風景要多少才列進入鏡清單（門檻的幾成） */
const NOTABLE = 0.4;
/** 大片的背景：列進入鏡清單，但不算「混搭」 */
const BACKDROP = new Set<View>(['sunset', 'sunrise', 'sea', 'clouds', 'road', 'grass', 'beach']);
/** 風景照的分數（比好好拍景點低，但比什麼都沒拍到好） */
const VIEW_POINTS = 30;
/** 空拍加幾分：天上看什麼都小小的，主角大小很難拿分 */
const ALOFT_POINTS = 15;
/** 夕陽、日出要挑對天色又對著太陽：當風景照拍分數高一點，當背景也加分 */
const GOLDEN_POINTS = 60;
const GOLDEN_BONUS = 12;
/** 鏡頭離太陽幾度以內算朝著它拍（再偏就只剩淡淡的天色） */
const GOLDEN_NEAR = 50;
/** 混搭：入鏡清單裡至少幾樣（背景不算），其中至少幾樣是東西（不是風景） */
const MIX_ALL = 3;
const MIX_SUBJECTS = 2;
/** 入鏡清單最多列幾樣 */
const CAST_MAX = 6;
/** 照片中間那塊（core）多重要：完全不在中間的東西只算一成，整個在中間的算兩倍多 */
const FOCUS_BASE = 0.1;
const FOCUS_CORE = 2;
/** 不大的主角，看得到的部分在照片中間不到這麼多，有一大片風景時就當配角 */
const ASIDE_CORE = 0.25;
/** 同一種好幾個：最搶戲的那個全算，其他的算一半（旁邊一堆切到邊的，搶不走正中間的主角） */
const CROWD_SHARE = 0.5;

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
const SPOT_TALK: Record<string, SpotTalk> = { lot: 'wip', board: 'notice', works: 'museum' };
const TALKS = new Set<NoteKey>(Object.values(SPOT_TALK));

/** 各種東西有多上鏡：同樣大小時誰當主角（寶箱怪最搶戲） */
const STAR_POWER: Record<SubjectKind, number> = {
  mimic: 3,
  me: 1.6,
  chest: 1.2,
  spot: 1,
  thing: 1,
  slime: 0.8,
};
/** 大噗溜王後面永遠跟著一整排史萊姆，要夠搶戲才不會被跟班搶走主角 */
const KING_POWER = 2.5;
/** 蟲那麼小，拉近了對準牠就是要拍牠：放在照片中間時，搶得過後面一整棟房子 */
const BUG_POWER = 20;
/** 幾隻以上算一群 */
const BUG_CROWD = 3;
/** 獨角仙旁邊常常圍著一群發亮的螢火蟲，稀客優先 */
const BEETLE_POWER = 60;

export function scorePhoto(facts: PhotoFacts): PhotoScore {
  const seen = facts.subjects.filter(isSeen);
  // 同一種的合起來（一片向日葵、一群史萊姆），照搶戲程度排好
  // （一朵朵小到不算拍到，合起來的一片花田還是算）
  const groups = cluster(facts.subjects)
    .filter((g) => isSeen(g.subject))
    .sort((a, b) => b.presence - a.presence)
    .map((g) => g.subject);
  const biggest = groups[0] ?? null;
  // 主角小到看不見（或小小的、又擠在旁邊），旁邊卻有一大片風景：這是一張風景照
  const view = facts.scenery ? viewOf(facts.scenery) : null;
  const main = view && (!biggest || isAside(biggest)) ? null : biggest;
  const notes: Note[] = [];
  const add = (key: NoteKey, points: number) => notes.push({ key, points: Math.round(points) });

  if (!main) {
    if (view) add(view, isGolden(view) ? GOLDEN_POINTS : VIEW_POINTS);
    else add('nothing', 15);
  } else {
    const selfie = main.kind === 'me';
    add('subject', 40);
    // 大小（自拍的臉大大的很正常，塞滿也不扣）
    const { tiny, good } = sizesOf(main);
    if (main.area < tiny) add('tiny', 0);
    else if (selfie && main.area >= good) add('size', 25);
    else if (main.area < good) add('small', 8 + (17 * (main.area - tiny)) / (good - tiny));
    else if (main.area <= GOOD_MAX) add('size', 25);
    else if (main.area <= HUGE) add('size', 18);
    else add('huge', 8);
    // 建築整棟都在照片裡（全貌）加分；切掉一塊就扣，切越多扣越多
    // （自拍本來就只拍得到上半身，被切到不算）
    if (main.cut <= WHOLE && main.kind === 'spot') add('whole', 10);
    else if (main.cut > CUT && !selfie) add('cut', -Math.min(25, 8 + main.cut * 40));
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
    // 自拍；後面還有景點、東西、史萊姆一起入鏡就是合照
    if (selfie) {
      add('selfie', 5);
      if (groups.some((g) => g.kind !== 'me' && g.area * g.visible >= TINY)) add('twoShot', 10);
    }
  }

  // 蟲：沒把牠嚇跑就加分；螢火蟲要等牠亮，獨角仙光是遇到就很難得
  if (main && isBug(main.id) && main.id !== 'butterfly_away') add('sneak', 6);
  if (main?.id === 'firefly' && main.lit) add('glow', 12);
  if (groups.some((g) => g.id === 'beetle')) add('beetle', 12);

  // 角度、光線
  if (facts.pitch > 35) add('sky', -10);
  else if (facts.pitch < -40 && !facts.aloft) add('ground', -10); // 在天上拍，往下看才看得到島
  // 夕陽、日出就是要對著太陽拍，不算逆光
  const golden = facts.scenery && goldenOf(facts.scenery);
  if (golden && main) add(golden, GOLDEN_BONUS);
  if (facts.sun < 30 && !golden) add('backlit', -10);

  // 加分：史萊姆、好幾個景點、寶箱怪
  const slimes = seen.filter((s) => s.kind === 'slime');
  if (main?.kind === 'slime') add('slimeStar', 8);
  else if (slimes.length) add('cameo', 8);
  if (seen.filter((s) => s.kind === 'spot').length >= 2) add('crowd', 6);
  if (seen.some((s) => s.kind === 'mimic')) add('mimic', 25);
  // 跟著龍飛的時候拍的
  if (facts.aloft) add('aloft', ALOFT_POINTS);
  // 大量發生時拍到史萊姆：稀有印章
  if (facts.rush && slimes.length) add('rush', 10);

  // 入鏡清單；好幾種東西混在一起（例如史萊姆＋樹＋兩棟建築）是混搭
  const scenery = facts.scenery ? notable(facts.scenery) : [];
  const all = [...groups.map(member), ...scenery.map((id) => ({ id, n: 1 }))];
  const props = scenery.filter((v) => !BACKDROP.has(v)).length;
  if (groups.length >= MIX_SUBJECTS && groups.length + props >= MIX_ALL) add('mix', 5);

  const total = notes.reduce((n, note) => n + note.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(total)));
  return {
    score,
    stars: starsOf(score),
    notes,
    main,
    cast: all.slice(0, CAST_MAX),
    found: all.map((m) => m.id),
    comment: pickComment(notes, score, main),
  };
}

/** 0～100 分換成 0～5 顆星 */
export const starsOf = (score: number): number => Math.max(0, Math.min(5, Math.ceil(score / 20)));

function powerOf({ id, kind }: Subject): number {
  if (id === 'beetle') return BEETLE_POWER;
  if (isBug(id)) return BUG_POWER;
  return id === 'slime_king' ? KING_POWER : STAR_POWER[kind];
}

/** 誰比較搶戲：看得到的大小 × 留在照片裡的比例 × 上鏡程度 × 擺得多中間 */
function presence(s: Subject): number {
  const power = powerOf(s);
  return s.area * s.visible * (1 - s.cut) * power * (FOCUS_BASE + FOCUS_CORE * coreOf(s));
}

/** 主角只是配角：看得到的部分太小，或不大、又不在照片中間 */
function isAside(s: Subject): boolean {
  const seen = s.area * s.visible;
  const { tiny, good } = sizesOf(s);
  // 一群蟲本來就散在整張照片裡，不用擠在中間
  if (isBug(s.id) && (s.n ?? 1) >= BUG_CROWD) return seen < tiny;
  return seen < tiny || (seen < good && coreOf(s) < ASIDE_CORE);
}

/** 看得到的部分有多少在照片中間；沒量的話，中心點在中間那塊就當全部在，不然當一點點 */
function coreOf(s: Subject): number {
  if (s.core !== undefined) return s.core;
  const near = 1 / 6 + 1e-9; // 剛好在三分線上也算
  return Math.abs(s.x - 0.5) <= near && Math.abs(s.y - 0.5) <= near ? 1 : 0.2;
}

/**
 * 同一種東西（同樣的 kind、id）合起來：史萊姆、島上的東西（向日葵…）。景點、寶箱怪一個一個算。
 * 一起算出搶戲的程度：最搶戲的那個全算，其他的打折加上去
 */
function cluster(subjects: readonly Subject[]): { subject: Subject; presence: number }[] {
  const bunch = new Map<string, Subject[]>();
  subjects.forEach((s, i) => {
    const key = s.kind === 'thing' || s.kind === 'slime' ? `${s.kind}:${s.id ?? ''}` : `#${i}`;
    bunch.set(key, [...(bunch.get(key) ?? []), s]);
  });
  return [...bunch.values()].map((list) => {
    const each = list.map(presence).sort((a, b) => b - a);
    const rest = each.slice(1).reduce((n, p) => n + p, 0);
    return {
      subject: list.length === 1 ? list[0] : merge(list),
      presence: each[0] + CROWD_SHARE * rest,
    };
  });
}

/** 好幾個合成一個：面積加起來，其他照面積平均 */
function merge(list: readonly Subject[]): Subject {
  const area = list.reduce((n, s) => n + s.area, 0);
  const seen = list.reduce((n, s) => n + s.area * s.visible, 0);
  const avg = (f: (s: Subject) => number, w: (s: Subject) => number) =>
    list.reduce((n, s) => n + f(s) * w(s), 0) / (list.reduce((n, s) => n + w(s), 0) || 1);
  const byArea = (s: Subject) => s.area;
  const bySeen = (s: Subject) => s.area * s.visible;
  return {
    kind: list[0].kind,
    id: list[0].id,
    area: Math.min(1, area),
    cut: avg((s) => s.cut, byArea),
    x: avg((s) => s.x, bySeen),
    y: avg((s) => s.y, bySeen),
    visible: area ? Math.min(1, seen / area) : 0,
    core: avg(coreOf, bySeen),
    n: list.reduce((n, s) => n + (s.n ?? 1), 0),
    ...(list.some((s) => s.lit) && { lit: true }),
  };
}

/** 這是誰：景點、東西、大噗溜王用自己的 id，其他用種類（slime、mimic、chest） */
export const nameOf = (s: Subject): string => s.id ?? s.kind;

/** 入鏡清單的一項 */
function member(s: Subject): CastMember {
  return { id: nameOf(s), n: s.n ?? 1 };
}

/** 照片裡有哪些風景值得一提（超過門檻幾成），越突出的越前面 */
function notable(s: Scenery): View[] {
  return VIEWS.filter((v) => (s[v] ?? 0) >= ENOUGH[v] * NOTABLE).sort(
    (a, b) => (s[b] ?? 0) / ENOUGH[b] - (s[a] ?? 0) / ENOUGH[a],
  );
}

/** 這張風景照拍的是什麼：超過門檻最多倍的那種（一樣多時，VIEWS 排前面的先）；都不夠多就是 null */
export function viewOf(s: Scenery): View | null {
  const golden = goldenOf(s);
  if (golden) return golden; // 夕陽、日出最難得，底下的海再大片也讓它
  let best: View | null = null;
  let most = 1;
  for (const v of VIEWS) {
    const k = (s[v] ?? 0) / ENOUGH[v];
    if (k >= most && (best === null || k > most)) {
      best = v;
      most = k;
    }
  }
  return best;
}

/** 照片裡有沒有夕陽、日出 */
export function goldenOf(s: Scenery): GoldenView | null {
  return (['sunset', 'sunrise'] as const).find((v) => (s[v] ?? 0) >= ENOUGH[v]) ?? null;
}

/** 傍晚、清晨拍的照片：鏡頭朝著太陽（差 sun 度），天空和雲就算夕陽、日出 */
export function withSun(scenery: Scenery, view: GoldenView, sun: number): Scenery {
  if (sun > GOLDEN_NEAR) return scenery;
  return { ...scenery, [view]: (scenery.sky ?? 0) + (scenery.clouds ?? 0) };
}

/** 是不是風景照的評語 */
export const isView = (key: string): key is View => (VIEWS as readonly string[]).includes(key);

/** 入鏡清單的這一項是不是大片的背景（海、雲、路、草地、沙灘）：混搭的評語不講它 */
export const isBackdrop = (id: string): boolean => BACKDROP.has(id as View);

/**
 * 照最值得講的事挑評語：
 * 寶箱怪 > 自拍（有合照講合照） > 空拍（龍在抓魚就講抓魚，不然講跟飛或空拍） > 風景照 > 沒拍到 > 太小 > 景點自己的話題（施工中、公布欄） > 主角是哪種東西（帆船、腳踏車、向日葵、碼頭） > 夕陽、日出 > 其他毛病 > 最佳拍照點 > 混搭 > 全貌 > 好幾棟一起 > 史萊姆亂入 > 照分數講好話
 */
function pickComment(notes: Note[], score: number, main: Subject | null): CommentKey {
  const has = (key: NoteKey) => notes.some((n) => n.key === key);
  if (has('mimic')) return 'mimic';
  if (main?.kind === 'me') return has('twoShot') ? 'selfieWith' : 'selfie';
  if (has('aloft')) {
    if (main?.id === 'sigiroll_dragon') return 'dragonRide';
    return isThing(main?.id) && main.id.startsWith('dragon_') ? main.id : 'aloft';
  }
  const view = notes.find((n) => isView(n.key));
  if (view && !main) return view.key as View;
  if (has('nothing')) return 'nothing';
  if (has('tiny')) return 'tiny';
  const talk = notes.find((n) => TALKS.has(n.key));
  if (talk) return talk.key as SpotTalk;
  if (isThing(main?.id)) return main.id;
  if (main?.kind === 'thing') return 'thing';
  if (view) return view.key as View; // 建築後面是夕陽、日出
  if (has('blocked')) return 'blocked';
  if (has('cut')) return 'cut';
  if (has('backlit')) return 'backlit';
  if (has('sky') || has('ground')) return 'tilt';
  if (has('best')) return 'best';
  if (has('mix')) return 'mix';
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
