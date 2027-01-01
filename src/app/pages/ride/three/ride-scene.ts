import { isDevMode } from '@angular/core';
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  DirectionalLight,
  Euler,
  ExtrudeGeometry,
  Fog,
  HemisphereLight,
  type Material,
  MathUtils,
  Mesh,
  PointLight,
  MeshStandardMaterial,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  InstancedMesh,
  Frustum,
  Matrix4,
  Raycaster,
  Scene,
  Shape,
  SRGBColorSpace,
  Timer,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  type GoldenView,
  type PhotoFacts,
  type Subject,
  type Thing,
  withSun,
} from '../../../core/site/photo-score';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MAILBOX_AT, MailPost } from '../../../shared/three/mail-post';
import { LampPool } from '../../../shared/three/lamp-pool';
import type { Hour } from '../../../core/site/daylight';
import { branchOf } from '../../../core/site/koko-branch';
import { castsShadow, LAMP, Look } from '../../../shared/three/look';
import { LightSwitch } from '../../../shared/three/light-switch';
import { litOf, needsLamps, SkyCycle, SUN, sunDisc } from '../../../shared/three/sky-cycle';
import { canvasAlive, discardCanvas, shrinkCanvas } from '../../../shared/three/canvas-care';
import { Quality } from '../../../shared/three/quality';
import { type Candidate, type Measured, PHOTO_H, PHOTO_W, PhotoMeter } from './photo-facts';
import { tagIsland, tagPlants } from './scenery-tags';
import { DEFAULT_OUTFIT, type Outfit } from '../../../core/site/outfit';
import { Sea } from '../../../shared/three/sea';
import { Clouds } from '../../../shared/three/clouds';
import { Breeze } from '../../../shared/three/breeze';
import { DiceFountain } from '../../../shared/three/dice-fountain';
import {
  type AudioOut,
  type DragonSpot,
  SigirollTower,
} from '../../../shared/three/sigiroll-tower';
import { type CameraPose, DragonFollow } from '../../../shared/three/dragon-follow';
import { CaveMood } from '../../../shared/three/cave-mood';
import { Footing, realRocks } from '../../../shared/three/footing';
import { Grassland } from '../../../shared/three/grassland';
import { tileInstances } from '../../../shared/three/instance-tiles';
import { IslandSkin } from '../../../shared/three/island-skin';
import { growSunflowers } from '../../../shared/three/sunflower';
import { fitHeight, loadMob } from '../../../shared/three/mob-loader';
import { HOME_ISLAND, isQuietKey, type RideIsland, type RideMode } from '../../../core/site/ride';
import { RouteRecorder } from '../../../core/site/route';
import { Bike } from './bike';
import { Bugs } from './bugs/bugs';
import { GhostRiders, type GhostTrip } from './ghost-riders';
import { findSpawns, RideSlimes } from './ride-slimes';
import { GOBLIN_OPEN } from '../../../core/site/bone-store';
import { BoneSacks } from '../../../shared/three/bone-sack';
import { buildBurrows, TUNNEL } from '../../../shared/three/burrow';
import { Goblin } from '../../../shared/three/goblin';
import { Treant } from '../../../shared/three/treant';
import { Walker } from '../../../shared/three/walker';
import { type FishRiver, RiverFish } from '../../../shared/three/river-fish';
import { RockMonster } from '../../../shared/three/rock-monster';
import { CrabSign } from '../../../shared/three/crab-sign';
import { type PreviewPlace, previewHook } from '../../../preview/preview-hook';
import { Emotes } from '../../../shared/three/emotes';
import { CrabRide } from './crab-ride';
import { type Bench, PLAZA_NEAR, PlazaWalk, type Trail } from './plaza-walk';
import type { Plate } from '../../../core/site/visitors';
import { DiceStall } from './dice-stall';
import {
  HOME_SHOP,
  nearHarbor,
  onPierFloor,
  onShopFloor,
  PIER_KEEP_OUT,
  type ShopSpot,
} from './koko-spot';
import { loadRentalBikes } from './rental-bikes';
import type { SampleState } from '../../../core/site/charms';
import { KokoStall, type StallSpots } from './koko-stall';
import { CharmRack } from './charm-rack';
import { TriGrid } from './tri-grid';
import { WalkCamera } from './walk-camera';
import { Mimic } from './mimic';
import { riderTint } from './rider';
import { Sky } from './sky';
import {
  type Exit,
  type Place,
  type RideData,
  RoadNet,
  type RoadName,
  type SpotData,
  STAR_LAPS,
  type StarPlace,
  starPlaces,
  wrap,
} from './road';

/**
 * 出海騎車的 3D 場景。純 Three.js，不依賴 Angular。
 *
 * 一趟的流程（phase）：
 * - sailing  小帆船載著腳踏車從外海開進碼頭，霧慢慢散開（點一下或按鍵可以跳過）；本島（sail: false）直接從碼頭出發
 * - landing  腳踏車從船上跳到碼頭
 * - riding   沿路騎：按住踩踏板，上坡變慢、下坡變快；逛島到了岔路選左或右，挑戰照固定的路線走
 * - photo    停下來拍照：鏡頭換成騎士的眼睛，可以左右轉一圈、抬頭低頭、拉近拉遠，但不能移動
 * - docked   騎回碼頭停好，等騎的人決定回家、繼續找星星，還是再騎一圈
 *
 * 兩種玩法（setMode）：還沒選之前腳踏車停在碼頭不會動。
 * - tour       逛島：按住踩踏板，停下來就能拍照；路上沒有星星、不計時
 * - challenge  挑戰：踩踏板要左右腳輪流（stroke），節奏越穩越快、同一隻腳連踩會打滑；不停下來拍照
 *
 * 星星挑戰：路上擺了一顆顆星星（starPlaces），騎過去就吃掉。從腳踏車開始動算起，吃完最後一顆為止；
 * 要繞哪幾條路、按什麼順序，就是騎的人自己的盤算。星星還沒吃完就回到碼頭，計時先停，
 * 可以掉頭繼續找（星星還在）或重新開始。用場景自己的時間（每格最多算 0.1 秒），
 * 裝置卡卡的時候車子走得慢、時間也算得少，對誰都公平。
 *
 * 拍照（只有逛島）：車子停住時告訴畫面可以拍（onCanPhoto），騎的人按 📷 才進入 photo（enterPhoto）。
 * 拖曳畫面（或方向鍵、WASD）轉頭，滾輪（R F、兩指）拉近拉遠；滑鼠點一下拍照、右鍵轉直轉橫（onTurn）。
 * 按 Esc 或沒用到的鍵不直接走，先問畫面（onAskLeave），騎的人確定了才 leavePhoto；
 * 按住空白鍵直接收起相機騎走，由騎車頁處理（它比場景早收到按鍵）。按快門那一格畫完，馬上把畫面正中間裁成
 * 3:2 的照片，再量照片裡有什麼（photo-facts.ts），一起交出去（onSnap）打分數。
 * 打卡點（景點）不會再硬停，只是拍照時的「主角」。
 *
 * 坐街機小螃蟹（toggleCrab，只有逛島）：車子停在電玩館前面時可以下車坐上去，讓牠載著繞圈（crab-ride.ts）。
 * 這時還是 riding，只是腳踏車停在路邊、鏡頭跟著小螃蟹；坐著一樣可以自拍。
 *
 * 跟著龍飛（followDragon，只有逛島）：車子在原地等，鏡頭跟著龍（dragon-follow.ts）；下車（leaveDragon）就飛回車子後面。
 * 這時也還是 riding。空中一樣可以進 photo，鏡頭留在龍旁邊跟著飛，只轉頭不自拍。
 *
 * 換裝（setShowcase）：車子煞停，鏡頭繞到騎士的斜前方，讓人看得到自己換了什麼；計時暫停。
 */

/** 換裝時騎士在畫面的哪裡：side 是面板在左邊（騎士偏右），bottom 是面板在下面（騎士偏上） */
export type Showcase = 'side' | 'bottom';

/** 換裝時看哪裡：body 是整個人，feet 是蹲低看腳（挑襪子、鞋子） */
export type ShowcaseFocus = 'body' | 'feet' | 'face';

export type RidePhase = 'sailing' | 'landing' | 'riding' | 'photo' | 'docked';

/** 小螃蟹：near 是在旁邊、可以坐上去；busy 是正在上下車；on 是坐在上面 */
export type CrabState = 'near' | 'busy' | 'on';

/** 骰子廣場：near 是車停在定點、可以下車；walking 是在廣場上走；pool 是走到池邊（可以許願） */
export type PlazaState = 'near' | 'walking' | 'pool';

/** 挑戰模式踩的是哪隻腳 */
export type Foot = 'L' | 'R';

/** 挑戰模式的節奏：下一腳該踩哪隻、連續踩穩了幾下、剛剛是不是同一隻腳連踩打滑 */
export interface Rhythm {
  next: Foot | null;
  combo: number;
  slip: boolean;
}

/** 前面有岔路（只有逛島）：可以選的路由左排到右，selected 是目前選的那條 */
export interface Fork {
  options: { name: RoadName; turn: number }[];
  selected: number;
}

/** 拍到的照片（PHOTO_W × PHOTO_H）和量好的照片內容 */
export interface Snap {
  photo: HTMLCanvasElement;
  facts: PhotoFacts;
}

export interface RideSceneOptions {
  /** 哪座島（路網在 /models/ride/<island>.json） */
  island: RideIsland;
  /** 模型放在哪（不含副檔名：<model>.glb、<model>.plants.glb） */
  model: string;
  /** 開場搭小帆船從外海開進來（本島不用，直接從碼頭出發） */
  sail: boolean;
  reducedMotion: boolean;
  /** 史萊姆大量發生中 */
  slimeRush?: boolean;
  onProgress?: (ratio: number) => void;
  /** 龍的聲音從這裡出去（網站音效的總音量） */
  audio?: AudioOut;
  onPhase: (phase: RidePhase) => void;
  /** 前面有岔路時送出選項；過了路口送出 null */
  onFork: (fork: Fork | null) => void;
  /** 時速（整數，給畫面上的碼表） */
  onSpeed: (kmh: number) => void;
  /** 星星挑戰騎了幾秒（每 0.1 秒送一次）；done 是全部吃完了，這就是成績 */
  onLap?: (seconds: number, done: boolean) => void;
  /** 吃了幾顆星星、一共幾顆 */
  onStars?: (got: number, total: number) => void;
  /** 現在能不能拍照（逛島、車子停住了） */
  onCanPhoto?: (can: boolean) => void;
  /** 小螃蟹能不能坐、坐上去了沒（null 是離牠很遠） */
  onCrab?: (state: CrabState | null) => void;
  /** 骰子廣場能不能下車、走到哪（null 是離廣場很遠） */
  onPlaza?: (state: PlazaState | null) => void;
  /** 長椅：can 走到椅子旁邊可以坐、on 坐著 */
  onSeat?: (state: 'can' | 'on' | null) => void;
  /** 車子停在碼頭上，可以進吊飾小舖 */
  onShop?: (near: boolean) => void;
  /** 車子停在碼頭那條路上：還沒出發，或騎回來停下 */
  onPier?: (parked: boolean) => void;
  /** 車子停在部屋的信箱旁邊、離開了 */
  onMailbox?: (near: boolean) => void;
  /** 站在小舖櫃檯前：吊飾和摳摳在畫面上的哪裡（鏡頭還在動是 null） */
  onStall?: (spots: StallSpots | null) => void;
  /** 走過路、也轉過視角了：操作提示可以收起來 */
  onWalkLearned?: () => void;
  /** 拍照時按了 Esc（stray 是 false）或沒用到的鍵（stray 是 true）：問騎的人要不要結束拍照 */
  onAskLeave?: (stray: boolean) => void;
  /** 拍照時按了滑鼠右鍵：相機轉直、轉橫 */
  onTurn?: () => void;
  /** 寶箱被拍到，寶箱怪跳出來了 */
  onMimic?: () => void;
  /** 按了快門 */
  onSnap?: (shot: Snap) => void;
  /** 挑戰模式每踩一腳（或打滑）送出節奏 */
  onRhythm?: (rhythm: Rhythm) => void;
  /** 騎回碼頭了：這一趟的路線（太短就沒有），留不留由騎的人決定 */
  onTrip?: (route: string | null) => void;
  /** 龍在畫面上的哪裡（每一格）；現在不能跟著飛、看不到牠是 null */
  onDragon?: (spot: DragonSpot | null) => void;
  /** 龍就在附近，只是不在畫面裡 */
  onOverhead?: (near: boolean) => void;
  /** 開始跟著龍飛、回到車子旁邊了 */
  onAloft?: (aloft: boolean) => void;
  /** 噗溜被點到，要喊一聲 */
  onPuliu?: () => void;
  /** 環境音：附近有多少海、多少樹（各 0～1），每零點幾秒送一次 */
  onSurroundings?: (around: { sea: number; leaves: number }) => void;
}

// ---------------------------------------------------------------- 手感

/** 踩踏板的推力、踩得到的最高速、空氣與路面的阻力、重力（上下坡）、煞車 */
const PUSH = 6;
const V_PEDAL = 6.5;
const DRAG = 0.16;
const GRAVITY = 5;
const BRAKE = 7;
const V_MAX = 15;
/** 一單位大約 1.2 公尺 */
const KMH = 3.6 * 1.2;
/** 離岔路多遠開始問要走哪邊 */
const FORK_AHEAD = 22;
/** 回到碼頭時，最後這段距離自動煞車停好 */
const DOCK_BRAKE = 2.2;
/** 霧：從多遠開始、多遠完全看不見（島很大，遠處的海岸淡淡的就好） */
const FOG_NEAR = 90;
const FOG_FAR = 420;
/** 雲：幾朵、離島中心多遠、多高、多大（都是島半徑的倍數） */
const CLOUDS = { count: 14, inner: 2.8, outer: 4.2, low: 0.7, high: 1.2, size: 0.18 };

// ---------------------------------------------------------------- 鏡頭

const FOV = 50;
/** 草皮多厚：草葉在外圈矮到這麼高就沉進草皮裡 */
const TURF_THICK = 0.14;
/**
 * 騎車的草地：整島鋪草皮，鏡頭附近 30 公尺見方再長短短密密的草葉（中心放在鏡頭前面 AHEAD × tile）。
 * 草葉只長在鏡頭附近（效能），邊界跟著人往前走，看起來像草是騎到才長出來的。這樣藏起來：
 * - 草皮壓暗到跟草葉的平均顏色一樣（tone），遠處不會是一條亮亮的淺綠帶
 * - 中心往前推（MEADOW_AHEAD），草葉多用在前面
 * - 密的那層從半徑一半就開始慢慢變矮，矮到跟草皮一樣高（floor = 草皮厚度）才收掉，像沉進草皮裡
 * - 草皮在遠處也看得到一根根草（turf.ts 把草變粗），草葉沉進去之後畫面還是草地，不是平平一片
 * - 外面再接一層 60 公尺見方的稀疏草葉（粗一點，看起來不會太空），在密的那層淡掉的地方接手，再慢慢淡掉
 */
const GRASS = {
  turf: { thickness: TURF_THICK, shells: 8, density: 12, tone: 0.8 },
  meadow: {
    count: 60000,
    tile: 30,
    height: 0.24,
    width: 0.045,
    fade: [0.5, 1] as const,
    floor: TURF_THICK,
  },
  far: {
    count: 20000,
    tile: 60,
    height: 0.26,
    width: 0.08,
    fade: [0.55, 1] as const,
    hollow: [0.25, 0.5] as const,
    floor: TURF_THICK,
  },
};
/** 草葉那塊的中心往鏡頭前面推（騎車只看前面，身後留一點給轉彎、拍照轉頭） */
const MEADOW_AHEAD = 0.35;
/** 稻草人多高（跟葉山的島首頁一樣：大約一個半史萊姆高，再乘上島的建築放大倍數） */
const SCARECROW_HEIGHT = 2.4;
/** 斜後方跟拍：在車後多遠、多高、往右偏多少 */
const CAM_BACK = 6.4;
const CAM_UP = 2.9;
const CAM_RIGHT = 1.6;
/** 上面這組跟拍距離是照多高的騎士調的（頭頂離地幾公尺） */
const CAM_EYE = 1.5;
/** 鏡頭離地面至少多高、離牆至少多遠（比近裁切面 0.3 再多一點） */
const CAM_FLOOR = 0.45;
const CAM_SKIN = 0.3;
/** 下車走路的鏡頭：看著人身高的幾成（坐著時低一點）、離人多近就不畫人 */
const WALK_LOOK = 0.8;
const SIT_LOOK = 0.5;
const WALK_HIDE = 0.9;
/** 坐在長椅上：鏡頭繞到人的前面，偏一側多少（弧度）、往下看多少、多遠 */
const SIT_VIEW = { side: 0.35, pitch: 0.15, dist: 3.9 };
/** 走回車上時鏡頭離車子超過這麼遠，就直接跳過去，不要一路飛過去 */
const CAM_JUMP = 14;
/** 自拍：鏡頭離臉多遠（公尺，照大人的身高；小孩近一點）、從上面往下看一點（弧度） */
/** 腳下的地面最多比預想的高、低多少（公尺） */
const STEP_HEAD = 0.9;
const DOWN = new Vector3(0, -1, 0);
/** 按下 📷 之後，鏡頭在這段時間內（秒）搬到眼睛前面 */
const RAISE_TIME = 0.4;
const SELFIE_ARM = 1.9;
const SELFIE_PITCH = -0.16;
/** 自拍棒碰到地面、牆、樹：鏡頭停在離它多遠的地方（比鏡頭的近裁切面再遠一點）、最短多長 */
const SELFIE_GAP = 0.45;
const SELFIE_MIN = 0.55;
/** 邊騎邊自拍：鏡頭往旁邊偏多少（弧度，背景才看得到路邊的風景）、轉過去要幾秒 */
const RIDE_SELFIE_SIDE = 0.4;
const RIDE_SELFIE_TURN = 0.5;
/** 幾秒量一次自拍棒前面有沒有擋到（每一格都量太花時間） */
const SELFIE_PROBE = 0.08;
const VOYAGE_TIME = 7.5;
/** 船從多遠的海上開過來 */
const VOYAGE_FROM = 58;
const HOP_TIME = 0.9;
/** 拍照：抬頭低頭最多幾度；拉近拉遠的視角範圍（度）。眼睛多高看騎士（Bike.eye） */
const PITCH_MAX = MathUtils.degToRad(70);
const ZOOM_MIN = 18;
const ZOOM_MAX = 60;
/** 島民證的大頭照：幾像素、視角多大、離臉多遠、對著頭骨上面多高（公尺）、底色 */
const PORTRAIT = { w: 336, h: 420, fov: 24, away: 1.9, up: 0.1, paper: '#cfe3ee' };
/** 按住方向鍵轉頭的速度（弧度／秒）；拖曳一個像素轉幾弧度 */
const TURN = 1.6;
const DRAG_TURN = 0.005;
/** 離小螃蟹繞圈的圓心多近可以坐 */
const CRAB_NEAR = 8;
/** 骰塔擋住鏡頭的範圍（半徑、高度） */
const TOWER_BLOCK_R = 2.9;
const TOWER_BLOCK_H = 6.4;
/** 車子離部屋的信箱幾公尺以內可以看信 */
const MAIL_NEAR = 7;
/** 吊飾小舖開在這條路上（碼頭）：車子停在這條路就能進去 */
const SHOP_ROAD = 'harbor';
/** 離島的碼頭那條路很長，要離攤子這麼近（公尺）才進得去 */
const BRANCH_NEAR = 13;
/** 離島的樹切成多大一塊（公尺，見 tileInstances） */
const PLANT_TILE = 110;
/** 坐著時的鏡頭：在牠繞的空地上（沒有樹擋著），離圓心多遠、落後牠多少弧度、比牠高多少、看牠的哪裡 */
const CRAB_CAM = { r: 4, behind: 1.9, up: 2.8, look: 1.3 };
/** 點得到小螃蟹：中心離地多高、半徑、最遠多遠（公尺，連頭上的牌子） */
const CRAB_TAP = { up: 1.8, r: 1.9, far: 25 };
/** 點得到噗溜（同上） */
const SLIME_TAP = { up: 0.5, r: 0.7, far: 40 };
/** 車子比這個慢就算停住，可以拍照；比 FOOT_DOWN 慢、又沒在踩，騎士就一腳踩地撐著 */
const STILL = 0.05;
const FOOT_DOWN = 0.3;
/** 寶箱在照片裡至少要看得到這麼多（照片面積比例），寶箱怪才會醒 */
const MIMIC_SEEN = 0.002;
/** 離最佳拍照點多近（公尺）算站在那裡：沿著路前後各幾步，不用停得很準 */
const BEST_R = 4;
/** 寶箱怪跳出來後幾秒才拍（剛落在洞口、張嘴的那一下） */
const MIMIC_SNAP = 0.5;
/** 星星：浮在路面上多高、騎到多近就吃掉、吃掉時彈一下的時間 */
const STAR_UP = 1.25;
const STAR_HIT = 1.6;
const STAR_POP = 0.35;
/** 吃完星星回碼頭的最後一段最長騎多遠（本島的碼頭全長 22.5 公尺，剛好從路口接上） */
const HOMESTRETCH = 25;
/** 站在小舖櫃檯、吊飾架前面看的時候，車子離鏡頭多近就先不畫 */
const COUNTER_CLEAR = 4;
const RACK_CLEAR = 2.5;
/**
 * 挑戰模式的踩踏板：每踩一腳往前推一下（越快推得越少），最高速看節奏穩不穩。
 * 比 STROKE_MIN 還快的連打不算（腳滑掉了），隔超過 STROKE_LOST 秒節奏就斷了；
 * 跟上一腳的間隔差不到 STEADY 就算踩穩了，連續踩穩 COMBO_FULL 下最高速多 COMBO_BONUS
 */
const STROKE_DV = 1.15;
const V_RHYTHM = 8.5;
const STROKE_MIN = 0.08;
const STROKE_LOST = 1.1;
const STEADY = 0.3;
const COMBO_FULL = 10;
const COMBO_BONUS = 0.5;
/** 同一隻腳連踩：打滑，速度剩下這麼多 */
const SLIP = 0.8;
/** 最後一腳之後多久曲柄還在轉（看起來還在踩） */
const STROKE_SPIN = 0.45;
/** 會轉的東西（風車葉片、燈塔的燈）每秒轉幾弧度 */
const SPIN = 0.9;
/** 船艙地板離船的原點多高（build_boat 的 FLOOR + RISE） */
const BOAT_DECK = 0.3;
/** 腳踏車的原點在輪子底下；路面帶子比路點高一點點 */
const ROAD_LIFT = 0.1;
/** 路燈真的打光的只有離鏡頭最近的這幾根（見 LampPool） */
const LAMP_LIGHTS = 6;
/** 畫面解析度最多是螢幕像素的幾倍：Retina 上 2 倍要畫 4 倍像素，1.5 倍肉眼幾乎分不出來 */
const MAX_PIXEL_RATIO = 1.5;

export class RideScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly quality = new Quality();
  private frames = 0;
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.3, FAR);
  private readonly timer = new Timer();
  private readonly hemi = new HemisphereLight();
  private readonly sun = new DirectionalLight();
  private readonly look = new Look();
  private lamps: LampPool | null = null;
  /** 小舖的燈籠：小舖晚一點才到，光先放好 */
  private readonly lantern = KokoStall.lantern();
  private readonly lights: LightSwitch;
  private readonly meter: PhotoMeter;
  private sea: Sea | null = null;
  private readonly breeze = new Breeze();
  private grassland: Grassland | null = null;
  private skin: IslandSkin | null = null;
  private readonly ahead = new Vector3();
  private clouds: Clouds | null = null;
  /** 天空（漸層背景、霧色、霧最多吃幾成），日夜切換時重畫 */

  private net: RoadNet | null = null;
  private bike: Bike | null = null;
  private boat: Object3D | null = null;
  private boatHome = new Vector3();
  /** 名字是 spin_<軸>_… 的物件：繞自己原點的那個軸一直轉 */
  private spinners: { obj: Object3D; axis: 'x' | 'y' | 'z' }[] = [];
  /** 打卡點（景點）：拍照時的主角 */
  private spots: SpotData[] = [];
  /** 景點在島上是哪幾個物件（json 的 parts） */
  private readonly spotParts = new Map<string, Object3D[]>();
  /** 島上有自己評語的東西（小帆船、腳踏車、每一朵向日葵） */
  private things: { id: string; parts: Object3D[] }[] = [];
  /** 島上的樹 [x, y, z, 樹冠半徑]（聽樹葉聲用） */
  private trees: readonly (readonly number[])[] = [];
  /** 直的拍（照片 2:3）；不然是橫的（3:2） */
  private tall = false;
  /** 島上跳來跳去的史萊姆（載不到就沒有） */
  private slimes: RideSlimes | null = null;
  /** 西羅來的怪物：躲在大樹後面的小樹精、裝成石頭的石頭怪 */
  private treant: Treant | null = null;
  private rock: RockMonster | null = null;
  /** 電玩館前面繞圈的街機小螃蟹 */
  /** 到處亂走、幫龍清骨頭的哥布林 */
  private goblin: Goblin | null = null;
  /** 小舖旁邊的地道口（世界座標） */
  private hole: Vector3 | null = null;
  private walker: Walker | null = null;
  private fish: RiverFish | null = null;
  private bugs: Bugs | null = null;
  /** 廣場中央的噴水骰塔（只有本島有） */
  private fountain: DiceFountain | null = null;
  /** 希戟羅之塔和住在上面的龍（本島才有） */
  private tower: SigirollTower | null = null;
  /** 小螃蟹繞圈的圓心 [x, y, z]；騎士正坐著（或正在上下車）；告訴畫面的狀態 */
  private walkerAt: readonly number[] | null = null;
  private crabRide: CrabRide | null = null;
  private crab: CrabState | null = null;
  private foot: PlazaWalk | null = null;
  private sparkle = false;
  private shop = false;
  private parked = false;
  /** 部屋的信箱（還沒開張是 null）；車子停在旁邊 */
  private mail: MailPost | null = null;
  private mailWord = '';
  private hasMail: boolean | null = null;
  private atMail = false;
  /** 別的訪客騎過的身影；這一趟的路線 */
  private ghosts: GhostRiders | null = null;
  /** 現在島上的身影是哪一批（JSON） */
  private ghostList = '';
  private recorder = new RouteRecorder();
  private plaza: PlazaState | null = null;
  /** 山洞裡的寶箱怪（只有本島有） */
  private mimic: Mimic | null = null;
  private cave: CaveMood | null = null;
  /** 碼頭邊的吊飾架和吊飾小舖（只有本島有）；牌子可能比架子先到 */
  private rack: CharmRack | null = null;
  private stall: KokoStall | null = null;
  /** 小舖蓋在哪；沒有小舖的島是 null */
  private shopSpot: ShopSpot | null = null;
  private plates: readonly Plate[] = [];
  /** 廣場上走路要繞開的東西（骰子攤） */
  private plazaBlocks: readonly Bench[] = [];
  private diceStall: DiceStall | null = null;
  /** 碼頭的東西都擺好了（或載不到，放棄了） */
  private pier: Promise<void> = Promise.resolve();
  private stallSign: readonly string[] = [];
  /** 小螃蟹頭上的牌子，和被點到時寫的字 */
  private crabSign: CrabSign | null = null;
  private crabCoin = '';
  /** 噗溜被點到喊的那一聲，冒在牠頭上 */
  private readonly emotes = new Emotes();
  private puliu = '';
  /** 鏡頭正湊在小舖前面 */
  private atStall = false;
  /** 站在小舖的櫃檯前面 */
  private atCounter = false;
  /** 鏡頭停在吊飾架前面，看自己掛的牌子 */
  private atRack = false;
  private samples: Readonly<Record<string, SampleState>> = {};
  private stallAt = '';
  /** 寶箱怪跳出來了，等牠撲到洞口張嘴才真的拍（照片裡是牠撲過來的樣子） */
  private waitMimic = false;
  /** 一般騎車時的上下視角（直向畫面比較寬） */
  private baseFov = FOV;
  /** 拍照的視線：左右（同 yaw 的算法）、上下（弧度，正是抬頭）、視角；turn、tilt 是按住方向鍵在轉 */
  private view = { yaw: 0, pitch: 0, fov: FOV, turn: 0, tilt: 0 };
  /** 這一格要按快門 */
  private snapping = false;
  private canPhoto = false;
  /** 拍照時按在畫面上的手指（拖曳轉頭、兩指縮放） */
  /** 拍照時按著的手指（滑鼠）：現在在哪、一共拖了多遠（滑鼠沒怎麼動就放開算「點一下」拍照） */
  private touches = new Map<number, { x: number; y: number; moved: number }>();
  private pinch = 0;
  private readonly lookQuat = new Quaternion();

  private phase: RidePhase = 'sailing';
  private phaseTime = 0;
  private place: Place | null = null;
  private speed = 0;
  private yaw = 0;
  private lean = 0;
  /** 停車一腳著地的程度（0～1），慢慢跟上目標 */
  private stand = 1;
  private pedaling = { key: false, pointer: false, button: false };
  private braking = false;
  private fork: { node: string; edge: string; exits: Exit[]; selected: number } | null = null;
  private lastKmh = -1;
  /** 星星挑戰：這一趟的時間（還沒開始動就是 null）、吃完了沒 */
  private lap: number | null = null;
  private lastTenths = -1;
  private stars: Star[] = [];
  private starsGot = 0;
  /** 挑戰的固定路線，和正在騎第幾段 */
  private lapRoute: readonly Exit[] = [];
  private leg = 0;
  private done = false;
  private readonly starLook = new MeshStandardMaterial({
    color: '#FFD34D',
    emissive: '#FFB300',
    emissiveIntensity: 0.5,
    roughness: 0.35,
  });
  private hop: { from: Vector3; fromYaw: number } | null = null;
  /** 玩法：還沒選是 null（腳踏車不會動） */
  private mode: RideMode | null = null;
  /** 挑戰模式的節奏：上一腳踩哪隻、什麼時候（秒）、跟再上一腳隔多久、連續踩穩幾下 */
  private rhythm = { foot: null as Foot | null, at: 0, gap: 0, combo: 0 };

  private readonly camTarget = new Vector3();
  private readonly cycle = new SkyCycle();
  private readonly beam = new Vector3();
  private readonly sky = new Sky();
  /** 開始畫了：從這裡開始，燈要先在背景準備好才能開 */
  private drawing = false;
  /** 天黑了：島民回去睡覺、充電 */
  private night = false;
  /** 海岸線（環境音量離海多遠用）、下一次聽四周還要幾秒 */
  private outline: [number, number][] = [];
  private hearing = 0;
  private disposed = false;
  private outfit: Outfit | null = null;
  private showcase: Showcase | null = null;
  private showcaseFocus: ShowcaseFocus = 'body';
  /** 拍照時轉過來自拍（鏡頭在騎士面前，騎士入鏡） */
  private selfie = false;
  /** 自拍棒現在能伸多長（被地面、牆、樹擋住就縮短）、下次什麼時候再量 */
  private selfieArm = SELFIE_ARM;
  private selfieProbe = 0;
  /** 邊騎邊自拍（逛島時）：鏡頭在騎士前面回頭看，車子照樣往前走 */
  private rideSelfie = false;
  /** 跟拍鏡頭 → 自拍鏡頭轉到哪了（0 是跟拍、1 是自拍） */
  private selfieBlend = 0;
  /** 跟拍鏡頭自己的位置（自拍的時候它照樣跟著車子走，轉回來才不會猛然一跳） */
  private readonly followPos = new Vector3();
  /** 會擋住自拍棒的東西：島（地形、房子、樹）和島上的植物 */
  private solids: Object3D[] = [];
  /** 鏡頭不能鑽進去的建築 */
  private readonly walls = new TriGrid();
  /** 地形（鏡頭不能鑽到下面、走路要知道地面多高） */
  private readonly terrain = new TriGrid();
  /** 鋪在地形上面的石板：馬路、廣場的走道 */
  private readonly paving = new TriGrid();
  /** 下車走路的鏡頭；現在是它在管嗎（許願時換別的鏡頭） */
  private readonly walkCam = new WalkCamera();
  private walkCamOn = false;
  /** 剛下車，鏡頭還沒接手 */
  private walkFresh = false;
  /** 走路時按著的方向鍵；走過、轉過視角了沒（操作提示用） */
  private readonly walkKeys = new Set<string>();
  private readonly learned = { walk: false, look: false };
  /** 廣場的長椅（人不能穿過去，可以坐） */
  private benches: Bench[] = [];
  /** 下車以後可以走的步道（本島） */
  private trails: readonly Trail[] = [];
  private seat: 'can' | 'on' | null = null;
  /** 樹幹（鏡頭不能鑽進去）：位置、半徑、高度，照 8 m 一格分開放 */
  private trunks = new Map<string, { x: number; z: number; r: number; y: number; top: number }[]>();
  private readonly ray = new Raycaster();
  /** 跟著龍飛的鏡頭；現在能不能跟（看完說明、在車上，騎車頁說的） */
  private flight: DragonFollow | null = null;
  private followable = false;
  private overhead = false;
  /** 騎車時按在畫面上的手指（滑鼠）：短短點一下龍是跟著牠飛，不是踩踏板 */
  private press: { id: number; x: number; y: number; at: number; moved: number } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private opts: RideSceneOptions,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // 由 tick 決定什麼時候重畫陰影

    // 檢查著色器有沒有寫錯要停下來等顯示卡，只有開發時才問
    this.renderer.debug.checkShaderErrors = isDevMode();

    this.meter = new PhotoMeter(this.renderer, this.scene);
    this.lights = new LightSwitch(this.renderer, this.scene, this.camera, (on) => {
      this.lamps?.show(on);
      this.lantern.visible = on;
      if (this.bike) this.bike.lamp.visible = on;
    });

    // 陽光的陰影只照腳踏車附近一塊，跟著車走（整座島太大，一張陰影貼圖會糊掉）
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    Object.assign(this.sun.shadow.camera, {
      left: -SUN_NEAR.half,
      right: SUN_NEAR.half,
      top: SUN_NEAR.half,
      bottom: -SUN_NEAR.half,
      near: 5,
      far: SUN_NEAR.far,
    });
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.listenToKeys();
  }

  private listenToKeys(): void {
    const { canvas } = this;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('blur', this.onBlur);
  }

  private ignoreKeys(): void {
    const { canvas } = this;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('blur', this.onBlur);
  }

  async load(): Promise<void> {
    const url = this.opts.model;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // 島分兩個檔：地形與地標、樹和花（GPU instancing）。進度條算兩個檔加起來
    const loaded = [0, 0];
    const total = [0, 0];
    const progress = (i: number) => (e: ProgressEvent) => {
      if (!e.lengthComputable || !e.total) return;
      loaded[i] = e.loaded;
      total[i] = e.total;
      if (total[0] && total[1])
        this.opts.onProgress?.((loaded[0] + loaded[1]) / (total[0] + total[1]));
    };
    const [gltf, plants, data, bike, scarecrow, skin, towers] = await Promise.all([
      loader.loadAsync(`${url}.glb`, progress(0)),
      loader.loadAsync(`${url}.plants.glb`, progress(1)),
      fetch(`/models/ride/${this.opts.island}.json`).then((r) => {
        if (!r.ok) throw new Error(`${this.opts.island}.json ${r.status}`);
        return r.json() as Promise<RideData>;
      }),
      Bike.load(this.look, this.outfit ?? DEFAULT_OUTFIT),
      loadMob('scarecrow').catch((err: unknown) => {
        console.warn('稻草人載入失敗', err);
        return null;
      }),
      IslandSkin.load(),
      this.isHome ? SigirollTower.load() : null,
    ]);
    if (this.disposed) return skin?.dispose();
    this.skin = skin;

    const root = gltf.scene;
    if (!this.isHome) tileInstances(plants.scene, PLANT_TILE);
    this.shopSpot = this.isHome
      ? HOME_SHOP
      : data.shop
        ? { at: new Vector3(...data.shop.at), facing: data.shop.facing }
        : null;
    this.tower = SigirollTower.install(towers, root, plants.scene, data.outline);
    this.tower?.setNight(this.night);
    growSunflowers(root);
    this.look.mouth = data.mouth;
    this.look.adopt(
      root,
      (mesh) => mesh.name !== 'terrain' && mesh.name !== 'lake' && castsShadow(mesh),
    );
    this.look.adopt(plants.scene);
    skin?.paveRoads(root);
    skin?.dressRocks(plants.scene);
    skin?.dressCliffs(this.breeze);
    this.breeze.adopt(root, plants.scene);
    this.look.lineUp(root, data.lamps);
    this.scene.add(root, plants.scene);
    this.solids = [root, plants.scene];
    this.placeMail();
    this.net = new RoadNet(data);
    // 骰子廣場的噴水骰塔；車子可以停在離廣場最近的那條路邊，下車走進去
    const plazaAt = root.getObjectByName('plaza')?.getWorldPosition(new Vector3());
    // 停車處選「通往廣場」那條路上離廣場最近的一點（高台上的路要隔著崖，走不下來）
    const hits = plazaAt
      ? this.net.edges
          .filter((e) => e.data.name === 'plaza')
          .map((edge) => ({ edge, ...edge.nearest(plazaAt.x, plazaAt.z) }))
      : [];
    const hit = hits.sort((a, b) => a.d - b.d)[0];
    const [sx, sy, sz] = hit ? hit.edge.at(hit.s) : [0, 0, 0];
    this.fountain = DiceFountain.install(
      root,
      plants.scene,
      data.edges.map((e) => e.pts.map(([x, , z]): [number, number] => [x, z])),
      hit && hit.d < 30 ? new Vector3(sx, sy, sz) : null,
    );
    this.fountain?.setSparkle(this.sparkle);
    this.collectTrunks(plants.scene); // 廣場清掉的樹不算
    this.collectBlockers(root, this.fountain?.root); // 塔另外用圓柱算
    this.collectLand(root);
    if (this.fountain) this.benches = findBenches(root, this.fountain.at);
    this.trails = data.trails ?? [];
    if (this.fountain?.area && this.isHome) {
      const stall = (this.diceStall = new DiceStall(this.fountain.floor, this.stallSign));
      this.scene.add(stall.root);
      this.plazaBlocks = [stall.block];
      this.collectBlockers(stall.root, undefined); // 鏡頭也別鑽進攤子
    }
    // 草皮要等廣場和走道的位置定了才鋪：廣場和走道上不長草
    const fx = this.fountain;
    const tower = this.tower;
    const shop = this.shopSpot;
    const paved = (x: number, z: number) =>
      this.isHome ? onPierFloor(x, z) : !!shop && onShopFloor(shop, x, z);
    this.grassland = await Grassland.load(
      `${url}.grass.png`,
      data.grass,
      GRASS,
      this.breeze,
      (x, z) => !!fx?.clears(x, z) || !!tower?.clears(x, z) || paved(x, z),
    );
    if (this.disposed) return;
    if (this.grassland) this.scene.add(...this.grassland.meshes);
    this.spots = data.spots ?? [];
    // 稻草人：放進島裡（取名 scarecrow），拍照時是景點的一部分，也會擋住後面的東西
    if (scarecrow && data.scarecrow) {
      fitHeight(scarecrow, SCARECROW_HEIGHT * (data.scale ?? 1));
      scarecrow.position.set(...data.scarecrow);
      scarecrow.name = 'scarecrow';
      root.add(scarecrow);
    }
    for (const spot of this.spots) {
      const parts = (spot.parts ?? []).map((n) => root.getObjectByName(n)).filter((o) => !!o);
      if (parts.length) this.spotParts.set(spot.id, parts);
    }
    this.things = findThings(root);
    const dice = this.scene.getObjectByName('thing_dice_stall');
    if (dice) this.things.push(...findThings(dice));
    // 史萊姆：等路網和地形都好了才找得到出現的地方；慢一點載好也沒關係，先開始騎
    this.loadMimic(data);
    const footing = new Footing(root, plants.scene, this.terrain);
    if (this.isHome) footing.block(PIER_KEEP_OUT);
    const floor = (x: number, z: number, near: number) => this.floorAt(x, z, near);
    const closed = this.isHome ? nearHarbor : undefined;
    void RideSlimes.load(this.net, footing, floor, this.opts.slimeRush, closed).then((slimes) => {
      if (!slimes || this.disposed) return;
      this.slimes = slimes;
      this.scene.add(...slimes.objects, this.emotes.root);
    });
    void Treant.load(root).then((treant) => {
      if (!treant || this.disposed) return;
      this.treant = treant;
      this.scene.add(treant.root);
    });
    if (data.fish?.length) {
      this.fish = new RiverFish(data.fish, this.opts.reducedMotion);
      this.scene.add(...this.fish.roots);
    }
    this.bugs = new Bugs(this.net, root, plants.scene, data);
    this.scene.add(this.bugs.root);
    void Walker.load(data.walker, this.night).then((walker) => {
      if (!walker || this.disposed) return;
      walker.setNight(this.night, true); // 載入途中換過日夜
      this.walker = walker;
      this.walkerAt = data.walker!.at;
      this.crabSign = new CrabSign(walker.root, this.crabCoin);
      this.scene.add(...walker.objects, this.crabSign.root);
    });
    // 石頭怪蹲在海邊的石頭旁邊；島上沒有那種石頭就蹲在路邊
    const rocks = realRocks(plants.scene);
    const roadside = rocks.length ? [] : findSpawns(this.net, footing, 1);
    void RockMonster.load(rocks, footing, roadside).then((rock) => {
      if (!rock || this.disposed) return;
      skin?.dressLikeRocks(rock.root);
      this.rock = rock;
      this.scene.add(rock.root);
    });
    void this.tower?.addDragon(this.look, () => this.applyMood());
    if (GOBLIN_OPEN) void this.addGoblin(data);
    this.bike = bike;
    if (this.outfit) void bike.setOutfit(this.outfit); // 載入途中又換過裝
    this.lapRoute = this.net.follow(STAR_LAPS[this.opts.island]);
    this.placeStars();
    // 本島的小帆船是首頁可以點的那艘（bld_boat）
    this.boat = root.getObjectByName('mob_boat') ?? root.getObjectByName('bld_boat') ?? null;
    if (this.boat) this.boatHome.copy(this.boat.position);
    root.traverse((obj) => {
      const m = /^spin_([xyz])_/.exec(obj.name);
      if (m) this.spinners.push({ obj, axis: m[1] as 'x' | 'y' | 'z' });
    });

    const lampScale = data.scale ?? 1; // 本島的路燈放大過，光也要照遠一點
    this.lamps = new LampPool(
      data.lamps.map(([x, y, z]) => [x, y - 0.2 * lampScale, z]),
      LAMP_LIGHTS,
      7.5 * lampScale,
    );
    this.scene.add(...this.lamps.objects, this.sky.mesh);
    if (this.shopSpot) {
      this.lantern.position.copy(this.shopSpot.at);
      this.scene.add(this.lantern);
    }
    // 會動的海面蓋住整座島再多一圈（約 1 一格）
    const reach = Math.max(...data.outline.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z))));
    const size = Math.max(170, Math.ceil(2 * (reach + 20)));
    this.sea = new Sea(data.outline, size, Math.ceil(size * 0.7), data.mouth);
    this.sea.seabed(root);
    this.outline = data.outline;
    this.scene.add(this.sea.surface, this.sea.floor);
    // 雲在遠遠的海上：騎車抬頭看得到，霧也蓋不掉
    this.clouds = new Clouds({
      count: CLOUDS.count,
      inner: reach * CLOUDS.inner,
      outer: reach * CLOUDS.outer,
      low: reach * CLOUDS.low,
      high: reach * CLOUDS.high,
      size: reach * CLOUDS.size,
    });
    this.scene.add(this.clouds.root);
    this.trees = data.scenery?.trees ?? [];
    // 拍照時認風景：島、植物照名字標，海、雲在這裡標
    tagIsland(root);
    tagPlants(plants.scene);
    this.sea.surface.userData['scenery'] = 'sea';
    this.sea.floor.userData['scenery'] = 'sea';
    this.clouds.root.userData['scenery'] = 'clouds';

    this.place = this.net.start();
    if (this.opts.reducedMotion || !this.opts.sail || !this.boat) this.startRiding();
    else this.startSailing();

    this.applyMood();
    this.applyQuality();
    this.resize();
    // 著色器先編好：不然是第一次入鏡才編，騎到那裡畫面會頓一下
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => null);
    if (this.disposed) return;
    this.timer.connect(document);
    this.drawing = true;
    this.renderer.setAnimationLoop(this.tick);
    previewHook.go = (to) => this.previewGo(to);
    void this.settle();
  }

  /** 換頁離開：停下來但不拆掉，回來時接回去就好，不用重新載入。還沒載好的不能留 */
  get keepable(): boolean {
    return this.drawing && this.isHome;
  }

  get alive(): boolean {
    return canvasAlive(this.renderer);
  }

  pause(): void {
    previewHook.go = null;
    this.renderer.setAnimationLoop(null);
    this.ignoreKeys();
    const { island, model, sail, reducedMotion, slimeRush } = this.opts;
    // 頁面已經走了：在它回來之前，什麼都不通知
    this.opts = {
      ...{ island, model, sail, reducedMotion, slimeRush },
      onPhase: () => {},
      onFork: () => {},
      onSpeed: () => {},
    };
    this.unwind();
    shrinkCanvas(this.renderer, this.sun);
  }

  /** 回到騎車頁：換上新的一組通知對象，從碼頭重新出發。天色跟離開時不一樣就先準備好燈再開始 */
  async resume(opts: RideSceneOptions, hour: Hour): Promise<void> {
    this.opts = opts;
    this.listenToKeys();
    if (hour !== this.cycle.hour) {
      this.drawing = false;
      this.setHour(hour);
      this.resize();
      await this.renderer.compileAsync(this.scene, this.camera).catch(() => null);
      if (this.disposed || this.opts !== opts) return; // 等的時候又走了
    }
    this.drawing = true;
    this.quality.restart();
    this.applyQuality();
    this.resize();
    this.startRiding();
    this.tick(performance.now()); // 馬上畫一格，換頁的過場才不會先看到空的
    previewHook.go = (to) => this.previewGo(to);
    this.renderer.setAnimationLoop(this.tick);
  }

  /** 只給預覽：逛逛選單帶路，把車子搬到離那裡最近的路上，面向它 */
  private previewGo(to: PreviewPlace): boolean {
    const [look, stand] = this.previewSpot(to);
    if (!look || !this.net || !this.bike) return false;
    const near = this.net.locate(...(stand ?? ([look.x, look.z] as const)));
    const { followable } = this;
    this.unwind();
    // 畫面上的按鈕也一起收，到了新的地方會再出來
    const { opts } = this;
    opts.onShop?.(false);
    opts.onMailbox?.(false);
    opts.onCrab?.(null);
    opts.onPlaza?.(null);
    opts.onSeat?.(null);
    opts.onFork?.(null);
    opts.onCanPhoto?.(false);
    opts.onOverhead?.(false);
    opts.onAloft?.(false);
    const s = MathUtils.clamp(near.s, 0.5, near.edge.length - 0.5);
    const [x, , z] = near.edge.at(s);
    const off = Math.cos(near.edge.heading(s) - Math.atan2(look.x - x, look.z - z));
    this.place = { edge: near.edge, s, dir: off < 0 ? -1 : 1 };
    this.setMode('tour');
    this.followable = followable;
    this.previewAside = to !== 'cave'; // 山洞前面有棕櫚葉擋著，騎車時看正前方，拍照才對準
    this.previewLook = to === 'shop' || to === 'mailbox' ? null : look; // 這兩個就在路邊，正正看就好
    this.startRiding();
    return true;
  }

  /** 剛搬到的時候鏡頭朝著要看的東西，一踩踏板就回到正後方 */
  private previewLook: Vector3 | null = null;
  private previewAside = true;

  private previewYaw(): number | null {
    if (Math.abs(this.speed) > 0.5 || this.foot) this.previewLook = null;
    const [to, from] = [this.previewLook, this.bike?.root.position];
    return to && from ? Math.atan2(to.x - from.x, to.z - from.z) : null;
  }

  /** 要看的東西在哪、站在哪裡看（沒寫就是最近的路邊） */
  private previewSpot(to: PreviewPlace): [Vector3 | null, (readonly [number, number])?] {
    const spot = (id: string): [Vector3 | null, (readonly [number, number])?] => {
      const s = this.spots.find((p) => p.id === id);
      return s ? [new Vector3(...s.look), s.best && [s.best[0], s.best[2]]] : [null];
    };
    if (to === 'shop') return [(this.stall && this.shopSpot?.at) ?? null];
    if (to === 'mailbox') return [this.mail && MAILBOX_AT];
    if (to === 'crab') return [this.walker?.root.getWorldPosition(new Vector3()) ?? null];
    if (to === 'rock') return [this.rock?.root.position.clone() ?? null];
    if (to === 'cave') return this.mimic ? spot('chest') : [null];
    if (to === 'bones') return [this.goblin && (this.tower?.pile?.at ?? null)];
    if (to === 'plaza') return [this.fountain?.at ?? null];
    return spot(to);
  }

  /** 騎到一半就換頁：人回到車上，車回到碼頭，正在做的事都收起來，跟剛載好的時候一樣 */
  private unwind(): void {
    if (this.flight) {
      this.tower?.follow(false);
      this.flight = null;
      this.widen(false);
    }
    this.crabRide?.abort();
    this.crabSign?.reset();
    this.emotes.clear();
    this.foot?.abort();
    this.bike?.takeBack();
    this.leaveShop();
    this.admirePlate(false);
    this.crabRide = this.foot = null;
    this.atStall = this.atMail = this.walkCamOn = this.walkFresh = false;
    this.selfie = this.rideSelfie = this.snapping = this.waitMimic = false;
    this.selfieBlend = this.lean = this.speed = 0;
    this.stand = 1;
    this.lastKmh = -1;
    this.press = this.hop = this.fork = null;
    this.crab = this.plaza = this.seat = this.showcase = null;
    this.canPhoto = this.shop = this.parked = this.overhead = this.followable = false;
    this.learned.walk = this.learned.look = false;
    this.canvas.style.cursor = '';
    this.onBlur(); // 放開所有按鍵
    this.walkKeys.clear();
    if (this.bike) this.bike.root.visible = true;
    this.phase = 'sailing';
    this.setMode(null);
    this.place = this.net!.start();
  }

  /** 已經看得到島了，剩下的在背後慢慢準備：碼頭的小舖，還有拍照的量尺 */
  private async settle(): Promise<void> {
    await (this.pier = this.openPier());
    if (!this.disposed) await this.meter.warm(this.camera, this.candidates());
  }

  /** 廣場骰子攤的牌子寫什麼，一行一句 */
  setStallSign(words: readonly string[]): void {
    this.stallSign = words;
    this.diceStall?.write(words);
  }

  /** 小螃蟹的牌子被點到時寫什麼（請投幣） */
  setCrabCoin(text: string): void {
    this.crabCoin = text;
    this.crabSign?.setCoin(text);
  }

  /** 噗溜被點到喊什麼 */
  setPuliu(word: string): void {
    this.puliu = word;
  }

  /** 哥布林要知道哪裡走得過去；別的島民的地盤先圍起來，車子和冒出來的史萊姆遇到了再讓路 */
  private async addGoblin(data: RideData): Promise<void> {
    if (!this.tower) return;
    const grid = await this.tower.survey(data.walker, PIER_KEEP_OUT);
    const { pile } = this.tower;
    const bike = () => this.bike?.root.position ?? null;
    const others = () => [
      ...(this.bike ? [this.bike.root.position] : []),
      ...(this.rock ? [this.rock.root.position] : []),
      ...(this.slimes?.objects.filter((o) => o.visible).map((o) => o.position) ?? []),
    ];
    const onDeliver = () => this.stall?.receive();
    const height = (x: number, z: number) => grid.heightAt(x, z);
    const sacks = new BoneSacks(TUNNEL.sacks, height);
    const guest = () => this.atCounter;
    const world = { grid, pile, tunnel: TUNNEL, sacks, others, bike, onDeliver, guest };
    const goblin = await Goblin.load(world, () => this.night);
    if (!goblin || this.disposed) return;
    this.goblin = goblin;
    const burrows = buildBurrows(height);
    this.hole = burrows[1]!.position;
    this.stall?.dig(this.hole);
    this.scene.add(goblin.root, sacks.root, ...burrows);
    this.things.push(...burrows.map((hole) => ({ id: 'burrow', parts: [hole] })));
  }

  /** 換天色：開始畫以後會演一段日落或日出，還沒開始（或減少動態效果）就直接換好 */
  setHour(hour: Hour): void {
    const instant = !this.drawing || this.opts.reducedMotion;
    this.cycle.set(hour, instant);
    this.setNight(hour === 'night');
    if (!instant) return;
    this.applyMood();
  }

  /** 島民的作息：天全黑才算晚上（傍晚、清晨還醒著），一按夜晚就開始往回走 */
  private setNight(night: boolean): void {
    this.night = night;
    this.walker?.setNight(night, this.opts.reducedMotion);
    this.goblin?.setNight(night, this.opts.reducedMotion);
    this.tower?.setNight(night);
  }

  setOutfit(outfit: Outfit): void {
    this.outfit = outfit;
    void this.bike?.setOutfit(outfit);
  }

  /** 換裝面板打開（null 是關上） */
  setShowcase(mode: Showcase | null, focus: ShowcaseFocus = 'body'): void {
    this.showcase = mode;
    this.showcaseFocus = focus;
  }

  /**
   * 選玩法（null 是還沒選：腳踏車停著）。換了玩法就是新的一趟：星星擺回去（逛島時收起來）、計時歸零
   */
  setMode(mode: RideMode | null): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.pedaling = { key: false, pointer: false, button: false };
    this.rhythm = { foot: null, at: 0, gap: 0, combo: 0 };
    if (this.net) this.resetRun();
    if (mode !== 'tour' && this.phase === 'photo') this.leavePhoto();
    if (mode !== 'tour') this.leaveDragon();
  }

  /**
   * 挑戰模式踩一腳。左右輪流才推得動，節奏越穩最高速越高；同一隻腳連踩會打滑
   */
  stroke(foot: Foot): void {
    if (this.mode !== 'challenge' || this.done || this.phase !== 'riding' || this.showcase) return;
    const now = performance.now() / 1000;
    const r = this.rhythm;
    if (r.foot === foot) {
      this.speed *= SLIP;
      r.combo = 0;
      r.at = now;
      this.opts.onRhythm?.({ next: foot === 'L' ? 'R' : 'L', combo: 0, slip: true });
      return;
    }
    const gap = now - r.at;
    if (r.foot && gap < STROKE_MIN) return;
    const lost = !r.foot || gap > STROKE_LOST;
    const steady = !lost && r.gap > 0 && Math.abs(gap - r.gap) < STEADY * r.gap;
    r.combo = lost ? 0 : steady ? r.combo + 1 : Math.max(0, r.combo - 3);
    r.gap = lost ? 0 : gap;
    r.foot = foot;
    r.at = now;
    const top = V_RHYTHM * (1 + COMBO_BONUS * Math.min(1, r.combo / COMBO_FULL));
    this.speed = Math.min(V_MAX, this.speed + STROKE_DV * Math.max(0, 1 - this.speed / top));
    this.opts.onRhythm?.({ next: foot === 'L' ? 'R' : 'L', combo: r.combo, slip: false });
  }

  /** 按 📷：車子停住了才能拍。鏡頭換成騎士的眼睛，先看著車頭的方向 */
  enterPhoto(): void {
    if (this.flight) return this.enterAerial();
    if (!this.canPhoto || !this.bike) return;
    this.setCanPhoto(false);
    this.view = {
      yaw: this.previewYaw() ?? this.yaw,
      pitch: 0,
      fov: this.baseFov,
      turn: 0,
      tilt: 0,
    };
    this.pedaling = { key: false, pointer: false, button: false };
    this.braking = false;
    this.selfie = false;
    this.bike.root.visible = false; // 騎士自己拿著相機，不會入鏡
    this.setPhase('photo');
  }

  /** 跟著龍飛的時候拍照：鏡頭留在龍後面，先對著牠 */
  private enterAerial(): void {
    if (!this.flight?.aboard || this.phase !== 'riding') return;
    this.view = { yaw: 0, pitch: 0, fov: this.baseFov, turn: 0, tilt: 0 };
    this.selfie = false;
    this.setPhase('photo');
  }

  /** 騎車頁說現在可不可以跟著龍飛（看完說明、騎在車上） */
  setFollowable(on: boolean): void {
    this.followable = on;
  }

  private get canFollow(): boolean {
    return (
      this.followable &&
      this.mode === 'tour' &&
      this.phase === 'riding' &&
      !this.flight &&
      !this.showcase &&
      !this.crabRide &&
      !this.foot &&
      !this.atCounter &&
      !!this.tower?.canFollow
    );
  }

  /** 點了龍（或牠旁邊的「跟著龍飛」）：車子停在原地，鏡頭飛過去跟著牠 */
  followDragon(): void {
    if (!this.canFollow || !this.bike) return;
    this.setRideSelfie(false);
    this.speed = 0;
    this.braking = false;
    this.pedaling = { key: false, pointer: false, button: false };
    this.setCanPhoto(false);
    this.setCrab(null);
    this.setPlaza(null);
    this.setShop(false);
    this.setPier(false);
    this.bike.lend(); // 騎士跟著飛走了，車子自己立著等
    this.flight = new DragonFollow(this.camera, this.tower!, this.baseFov);
    this.selfieBlend = 0;
    this.tower!.follow(true);
    this.widen(true);
    this.opts.onAloft?.(true);
  }

  /** 我要下車：飛回車子後面 */
  leaveDragon(): void {
    if (!this.flight || this.flight.leaving) return;
    if (this.phase === 'photo') this.leavePhoto();
    this.tower?.follow(false);
    this.bike?.takeBack();
    const position = new Vector3();
    this.desiredCamera(position, this.camTarget);
    this.keepCameraOut(position);
    HOMING.position.copy(position);
    HOMING.lookAt(this.camTarget);
    const to: CameraPose = {
      position,
      quaternion: HOMING.quaternion.clone(),
      fov: this.baseFov,
    };
    this.flight.leave(to);
  }

  /** 跟飛時的每一格鏡頭 */
  private fly(dt: number): void {
    const flight = this.flight!;
    if (this.tower?.asleep) this.leaveDragon(); // 天黑了，龍回窩睡覺
    const back = flight.update(dt);
    this.showSpeed(flight.leaving ? 0 : flight.velocity);
    if (this.phase === 'photo') {
      flight.turnHead(this.view.yaw, this.view.pitch);
      if (this.camera.fov !== this.view.fov) {
        this.camera.fov = this.view.fov;
        this.camera.updateProjectionMatrix();
      }
    }
    if (!back) return;
    this.flight = null;
    this.widen(false);
    this.placeBike(0);
    this.opts.onAloft?.(false);
  }

  /** 從天上看得到整座島和很遠的海：影子的範圍從車子附近放大到全島，鏡頭也看遠一點 */
  private widen(on: boolean): void {
    const far = this.sea?.widen(on) ?? FAR;
    this.camera.far = on ? far : FAR;
    this.camera.updateProjectionMatrix();
    const half = on ? SUN_WIDE.half : SUN_NEAR.half;
    Object.assign(this.sun.shadow.camera, {
      left: -half,
      right: half,
      top: half,
      bottom: -half,
      far: on ? SUN_WIDE.far : SUN_NEAR.far,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.followSun();
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** 坐上小螃蟹；已經坐著就下來。車子要停在牠附近 */
  toggleCrab(): void {
    if (this.crabRide) return this.crabRide.getOff();
    if (this.crab !== 'near' || !this.walker || !this.bike) return;
    this.setRideSelfie(false);
    this.crabRide = CrabRide.start(this.walker, this.bike, this.scene);
    if (!this.crabRide) return;
    this.setCanPhoto(false);
    this.setCrab('busy');
  }

  private setCrab(state: CrabState | null): void {
    if (state === this.crab) return;
    this.crab = state;
    this.opts.onCrab?.(state);
  }

  /** 騎士在小螃蟹那邊：鏡頭朝向、時速跟著牠；回到腳踏車上就接著騎 */
  private crabTrip(dt: number): void {
    const { crabRide, walker } = this;
    if (!crabRide || !walker) return;
    if (crabRide.update(dt)) {
      this.crabRide = null;
      this.pedaling = { key: false, pointer: false, button: false };
      this.stand = 1;
      this.placeBike(0);
      return;
    }
    const f = new Vector3(0, 0, 1).applyQuaternion(crabRide.focus.quaternion);
    this.yaw = Math.atan2(f.x, f.z);
    if (this.crab === 'on' && !crabRide.seated) this.setRideSelfie(false); // 要下來了
    this.setCrab(crabRide.seated ? 'on' : 'busy');
    this.showSpeed(crabRide.seated ? walker.velocity : 0);
  }

  /** 小螃蟹頭上的牌子：跳上去就多一塊 2P */
  private showCrabSign(dt: number, animate: boolean): void {
    const ridden = !!this.crabRide && this.crabRide.focus === this.walker?.root;
    this.crabSign?.update(dt, this.camera, this.night, ridden, animate);
  }

  /** 時速（整數）變了才告訴畫面 */
  private showSpeed(speed: number): void {
    const kmh = Math.round(speed * KMH);
    if (kmh === this.lastKmh) return;
    this.lastKmh = kmh;
    this.opts.onSpeed(kmh);
  }

  /** 別的訪客騎過的身影：騎到一半才拿到也沒關係，著色器編好了才放進來，畫面不會頓 */
  async setGhosts(trips: readonly GhostTrip[]): Promise<void> {
    if (!this.net) return;
    // 回來騎第二趟：同一批人就讓他們繼續騎，有新的才換
    const list = JSON.stringify(trips);
    if (list === this.ghostList) return;
    this.ghostList = list;
    const ghosts = await GhostRiders.load(trips, this.net, riderTint(this.cycle.now));
    if (!ghosts || this.disposed || list !== this.ghostList) return;
    for (const o of ghosts.objects)
      await this.renderer.compileAsync(o, this.camera, this.scene).catch(() => null);
    if (this.disposed || list !== this.ghostList) return ghosts.dispose();
    this.dismissGhosts();
    this.ghosts = ghosts;
    ghosts.setTint(riderTint(this.cycle.now)); // 載入途中天色變了
    this.scene.add(...ghosts.objects);
  }

  private dismissGhosts(): void {
    if (!this.ghosts) return;
    this.scene.remove(...this.ghosts.objects);
    this.ghosts.dispose();
    this.ghosts = null;
  }

  private get isHome(): boolean {
    return this.opts.island === HOME_ISLAND;
  }

  /** 碼頭的小舖、出租腳踏車和吊飾架（離島只有小舖）：可以騎了才載，不拖慢進島；著色器編好才放進來 */
  private async openPier(): Promise<void> {
    const [rack, stall, rental] = await Promise.all([
      this.isHome
        ? CharmRack.load().catch((err: unknown) => (console.warn('吊飾架沒來', err), null))
        : null,
      this.shopSpot &&
        KokoStall.load(this.lantern, this.shopSpot, branchOf(this.opts.island)?.look ?? null).catch(
          (err: unknown) => (console.warn('吊飾小舖沒開', err), null),
        ),
      this.isHome
        ? loadRentalBikes().catch((err: unknown) => (console.warn('出租腳踏車沒來', err), null))
        : null,
    ]);
    if (this.disposed) return;
    rack?.setPlates(this.plates);
    stall?.setLit(litOf(this.cycle.now));
    stall?.show(this.samples);
    for (const o of [rack?.root, stall?.root, rental]) {
      if (!o) continue;
      await this.renderer.compileAsync(o, this.camera, this.scene).catch(() => null);
      if (this.disposed) return;
      this.scene.add(o);
      this.collectBlockers(o, stall?.parts[1]); // 摳摳會動，不拿來擋鏡頭
    }
    this.rack = rack;
    this.stall = stall;
    if (this.hole) stall?.dig(this.hole);
    if (stall)
      this.things.push({ id: this.isHome ? 'koko_shop' : 'koko_branch', parts: stall.parts });
    if (rack) this.things.push({ id: 'charm_rack', parts: [rack.root] });
    if (rental) this.things.push({ id: 'rental_bikes', parts: [rental] });
  }

  /** 鏡頭移到小舖的櫃檯前面，車子停著不動。小舖沒載到就回傳 false（改用不靠 3D 的畫面） */
  enterShop(): boolean {
    if (!this.stall || !this.bike) return false;
    if (this.atCounter) return true;
    this.atCounter = true;
    this.stall.serve(true);
    this.setRideSelfie(false);
    this.speed = 0;
    this.pedaling = { key: false, pointer: false, button: false };
    return true;
  }

  /** 等小舖到了再進去（從首頁點小舖直接過來的時候） */
  whenPierOpen(): Promise<void> {
    return this.pier;
  }

  leaveShop(): void {
    if (!this.atCounter) return;
    this.atCounter = false;
    this.skipGive();
    this.stall?.serve(false);
    if (this.bike) this.bike.root.visible = true;
    this.showStall(null);
  }

  /** 在小舖裡走過去看旁邊的洞，或回到櫃檯；沒有洞可以看就回傳 false */
  peekHole(on: boolean): boolean {
    return this.atCounter && !!this.stall?.peek(on);
  }

  /** 屋簷下的吊飾：還沒拍到的只掛一張「？」卡片 */
  setSamples(states: Readonly<Record<string, SampleState>>): void {
    this.samples = states;
    this.stall?.show(states);
  }

  /**
   * 島民證的大頭照：只畫騎士，正面、白天的顏色。借畫面的 canvas 畫一格、裁下來，
   * 同一格裡馬上把島畫回去，看不出來閃過
   */
  portrait(): HTMLCanvasElement | null {
    const rider = this.bike?.riderRoot;
    const head = rider?.getObjectByName('Head');
    if (!rider || !head) return null;
    const { width: w, height: h } = this.renderer.domElement;
    const size = rider.scale.y;
    const at = head.getWorldPosition(new Vector3());
    at.y += PORTRAIT.up * size;
    const ahead = new Vector3(0, 0, 1).applyQuaternion(rider.getWorldQuaternion(new Quaternion()));
    const camera = new PerspectiveCamera(PORTRAIT.fov, w / h, 0.05, 20);
    camera.position.copy(at).addScaledVector(ahead, PORTRAIT.away * size);
    camera.lookAt(at);
    // 直的畫面裁不到那麼高：照窄的那一邊算視角
    const side = Math.min(h, (w * PORTRAIT.h) / PORTRAIT.w);
    camera.zoom = side / h;
    camera.updateProjectionMatrix();

    this.bike!.setTint(new Color(1, 1, 1));
    const clear = this.renderer.getClearColor(new Color());
    this.renderer.setClearColor(PORTRAIT.paper);
    this.renderer.render(rider, camera);
    const photo = document.createElement('canvas');
    photo.width = PORTRAIT.w;
    photo.height = PORTRAIT.h;
    const wide = (side * PORTRAIT.w) / PORTRAIT.h;
    photo
      .getContext('2d')!
      .drawImage(
        this.renderer.domElement,
        ...([(w - wide) / 2, (h - side) / 2, wide, side] as const),
        ...([0, 0, PORTRAIT.w, PORTRAIT.h] as const),
      );
    this.renderer.setClearColor(clear);
    this.bike!.setTint(riderTint(this.cycle.now));
    this.draw();
    return photo;
  }

  kokoSays(away: boolean): void {
    if (this.atCounter) this.stall?.say(away);
  }

  /** 分店店長被認出來，變裝掉下來 */
  kokoSlips(): void {
    if (this.atCounter && !this.opts.reducedMotion) this.stall?.slip();
  }

  /** 鏡頭停好了才說東西在哪裡，差不到一個像素就不用再說 */
  private showStall(spots: StallSpots | null): void {
    const key = spots
      ? [...Object.values(spots.charms), spots.head, spots.hole ?? []]
          .map((p) => p.map(Math.round))
          .join()
      : '';
    if (key === this.stallAt) return;
    this.stallAt = key;
    this.opts.onStall?.(spots);
  }

  /** 鏡頭湊到小舖前面，看摳摳掏出 id 那種吊飾；關掉動態效果就不演。skipGive 提早結束 */
  async giveCharm(id: string, onSound: () => void): Promise<void> {
    if (!this.stall || this.opts.reducedMotion) return;
    this.atStall = true;
    await this.stall.give(id, onSound);
    this.atStall = false;
  }

  skipGive(): void {
    this.stall?.stopGiving();
  }

  setPlates(plates: readonly Plate[]): void {
    this.plates = plates;
    this.rack?.setPlates(plates);
  }

  /** 鏡頭移到吊飾架前面看自己那塊牌子（車子停著等），或移回來。架子沒載到就回傳 false */
  admirePlate(on: boolean): boolean {
    this.atRack = on && !!this.rack;
    if (this.bike) this.bike.root.visible = true;
    return this.atRack;
  }

  /** 部屋的信箱：有沒拆的信就豎旗子；null 是信箱還沒開張 */
  setMail(mail: boolean | null): void {
    this.hasMail = mail;
    this.placeMail();
  }

  /** 島載好、信箱也開張了才搬 */
  private placeMail(): void {
    if (this.hasMail === null || !this.isHome || !this.solids.length) return;
    if (!this.mail) {
      this.mail = MailPost.install(this.scene);
      this.mail.setWord(this.mailWord);
      this.scene.add(this.mail.root);
    }
    this.mail.set(this.hasMail);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** 信箱上那塊「有信」，跟著語言換 */
  setMailWord(word: string): void {
    this.mailWord = word;
    this.mail?.setWord(word);
  }

  private setMailbox(near: boolean): void {
    if (near === this.atMail) return;
    this.atMail = near;
    this.opts.onMailbox?.(near);
  }

  private nearMailbox(): boolean {
    if (!this.mail || !this.canPhoto || !this.bike) return false;
    const { x, z } = this.bike.root.position;
    return Math.hypot(x - MAILBOX_AT.x, z - MAILBOX_AT.z) < MAIL_NEAR;
  }

  private setShop(near: boolean): void {
    if (near === this.shop) return;
    this.shop = near;
    this.opts.onShop?.(near);
  }

  private setPier(parked: boolean): void {
    if (parked === this.parked) return;
    this.parked = parked;
    this.opts.onPier?.(parked);
  }

  private setPlaza(state: PlazaState | null): void {
    if (state === this.plaza) return;
    this.plaza = state;
    this.opts.onPlaza?.(state);
  }

  /** 車子停在小舖這裡嗎：本島整段碼頭的路都算，離島要在攤子附近 */
  private nearShop(road: string): boolean {
    if (this.isHome) return road === SHOP_ROAD;
    const at = this.shopSpot?.at;
    return !!at && this.bike!.root.position.distanceTo(at) < BRANCH_NEAR;
  }

  /** 車子停在廣場的定點附近嗎 */
  private nearPlaza(): boolean {
    const area = this.fountain?.area;
    if (!area || !this.canPhoto || !this.bike) return false;
    const b = this.bike.root.position;
    return Math.hypot(b.x - area.stop.x, b.z - area.stop.z) < PLAZA_NEAR;
  }

  /** 下車逛廣場；已經在廣場上就走回腳踏車 */
  togglePlaza(): void {
    if (this.foot) return this.foot.leave();
    const area = this.fountain?.area;
    if (this.plaza !== 'near' || !area || !this.bike) return;
    this.setRideSelfie(false);
    this.foot = PlazaWalk.start(
      this.bike,
      this.scene,
      area,
      this.benches,
      this.trails,
      this.plazaBlocks,
      {
        ground: (x, z, near) => this.floorAt(x, z, near),
        blocked: (x, z, feet, r) =>
          this.walls.near(x, z, feet + 0.35, feet + 1.5, r) || this.hitsTrunk(x, z, feet, r),
      },
    );
    if (!this.foot) return;
    this.walkFresh = true;
    this.walkKeys.clear();
    this.touches.clear();
    this.pedaling.pointer = false;
    this.canvas.style.cursor = 'grab';
    this.setCanPhoto(false);
    this.setPlaza('walking');
  }

  /** 長椅：坐下／起身 */
  toggleSeat(): void {
    const foot = this.foot;
    if (!foot) return;
    if (foot.seatMoving) return;
    if (foot.sitting) return foot.standUp();
    foot.sit();
    if (foot.seatMoving)
      this.walkCam.turnTo(foot.yaw + Math.PI + SIT_VIEW.side, SIT_VIEW.pitch, SIT_VIEW.dist);
  }

  private setSeat(state: 'can' | 'on' | null): void {
    if (state === this.seat) return;
    this.seat = state;
    this.opts.onSeat?.(state);
  }

  /** 下車走路：x 往右、y 往前（畫面上的方向，長度最多 1）。鍵盤和畫面上的搖桿共用 */
  walkInput(x: number, y: number): void {
    if (!this.foot) return;
    this.walkKeys.clear();
    this.steerFoot(x, y);
  }

  private steerFoot(x: number, y: number): void {
    if (!this.foot) return;
    this.foot.input = { x, y };
    if (x || y) this.learn('walk');
  }

  /** 走過路、轉過視角，兩樣都會了就把提示收起來 */
  private learn(what: 'walk' | 'look'): void {
    if (this.learned[what]) return;
    this.learned[what] = true;
    if (this.learned.walk && this.learned.look) this.opts.onWalkLearned?.();
  }

  /** 騎士在廣場上：鏡頭跟著人，走到池邊就可以許願 */
  private footTrip(dt: number): void {
    const foot = this.foot;
    if (!foot) return;
    foot.view = this.walkCam.yaw;
    if (foot.update(dt)) {
      this.foot = null;
      this.walkCamOn = false;
      this.touches.clear();
      this.canvas.style.cursor = '';
      foot.focus.visible = true;
      this.pedaling = { key: false, pointer: false, button: false };
      this.stand = 1;
      this.placeBike(0);
      this.setSeat(null);
      this.setPlaza(null);
      if (this.camera.position.distanceTo(this.bike!.root.position) > CAM_JUMP) this.snapCamera();
      return;
    }
    this.yaw = foot.yaw;
    this.setSeat(foot.sitting || foot.seatMoving ? 'on' : foot.benchNear ? 'can' : null);
    this.setPlaza(foot.atPool ? 'pool' : 'walking');
    this.showSpeed(0);
  }

  /** 丟骰子許願：骰子飛進塔頂的洞，D20 狂轉，揭曉點數（onReveal）並出水柱、開花的效果 */
  throwDice(roll: number, onReveal: () => void): void {
    const from = this.foot?.position;
    if (!this.fountain || !from) return onReveal();
    this.fountain.wish(roll, from, !this.opts.reducedMotion, onReveal);
  }

  /** 這一天廣場閃閃發光（以前丟到過 20） */
  setSparkle(on: boolean): void {
    this.sparkle = on;
    this.fountain?.setSparkle(on);
  }

  /** 車子停在小螃蟹附近嗎 */
  private nearCrab(): boolean {
    if (!this.canPhoto || !this.walkerAt || !this.bike) return false;
    const [x, , z] = this.walkerAt;
    const b = this.bike.root.position;
    return Math.hypot(b.x - x, b.z - z) < CRAB_NEAR;
  }

  /**
   * 邊騎邊自拍（只有逛島）：鏡頭轉到騎士前面回頭看，車子照樣往前騎、選岔路、煞車。
   * 按快門用 rideShutter；停下來、靠岸、換裝就自己結束
   */
  setRideSelfie(on: boolean): void {
    this.rideSelfie =
      on &&
      this.phase === 'riding' &&
      this.mode === 'tour' &&
      !this.showcase &&
      !!this.bike &&
      (!this.crabRide || this.crabRide.seated);
    this.selfieProbe = 0;
  }

  /** 邊騎邊自拍時按快門（鏡頭還在轉過去的路上不算） */
  rideShutter(): void {
    if (this.phase === 'riding' && this.rideSelfie && this.selfieBlend >= 1) this.snapping = true;
  }

  /**
   * 自拍：鏡頭轉過來對著騎士（騎士和車子入鏡），再按一次轉回去看前面。
   * 自拍的時候拖曳畫面、按方向鍵，鏡頭繞著騎士的頭轉，像拿著自拍棒挑背景
   */
  setSelfie(on: boolean): void {
    if (this.phase !== 'photo' || on === this.selfie || !this.bike || this.flight) return;
    this.selfie = on;
    this.selfieProbe = 0;
    this.bike.root.visible = on;
    this.view.yaw += Math.PI;
    this.view.pitch = on ? SELFIE_PITCH : 0;
  }

  /** 結束拍照，鏡頭回到車後面（騎的人確定要走了） */
  leavePhoto(): void {
    if (this.phase !== 'photo') return;
    this.waitMimic = false;
    this.selfie = false;
    this.view.turn = this.view.tilt = 0;
    this.touches.clear();
    if (this.flight) return this.setPhase('riding'); // 還在天上，接著飛
    if (this.bike) this.bike.root.visible = true;
    // 跟拍鏡頭從眼睛看出去的地方接著轉回來，才不會猛然一跳
    const forward = new Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.camTarget.copy(this.camera.position).addScaledVector(forward, 5);
    this.setPhase('riding');
  }

  /**
   * 按快門：這一格畫完就裁成照片。
   * 寶箱在照片裡看得到的話，寶箱怪先跳出來，過一下下才拍
   */
  shutter(): void {
    if (this.phase !== 'photo' || this.waitMimic) return;
    if (this.mimic && !this.mimic.awake && this.inView(this.mimic.root)) {
      const [seen] = this.measure([this.mimic.candidate()]).subjects;
      if (seen && seen.area * seen.visible >= MIMIC_SEEN) {
        this.mimic.wake(this.camera.position);
        this.opts.onMimic?.();
        this.waitMimic = true;
        return;
      }
    }
    this.snapping = true;
  }

  /** 大概在不在畫面裡：先用外框粗略看一下，不在就不用仔細量 */
  private inView(o: Object3D): boolean {
    const { projectionMatrix, matrixWorldInverse } = this.camera;
    const seen = new Matrix4().multiplyMatrices(projectionMatrix, matrixWorldInverse);
    return new Frustum().setFromProjectionMatrix(seen).intersectsBox(new Box3().setFromObject(o));
  }

  /** 拍照時拉近（正）拉遠（負），step 是幾度 */
  zoom(step: number): void {
    if (this.phase !== 'photo') return;
    this.view.fov = MathUtils.clamp(
      this.view.fov - step,
      ZOOM_MIN,
      Math.max(ZOOM_MAX, this.baseFov),
    );
  }

  /** 畫面上的踩踏板按鈕 */
  setPedal(on: boolean): void {
    this.pedaling.button = on;
  }

  setBrake(on: boolean): void {
    this.braking = on;
  }

  /** 選岔路：直接指定第幾條，或往左（-1）、往右（1）挪一格 */
  choose(index: number): void {
    if (!this.fork) return;
    this.fork.selected = MathUtils.clamp(index, 0, this.fork.exits.length - 1);
    this.emitFork();
  }

  steer(delta: -1 | 1): void {
    if (this.fork) this.choose(this.fork.selected + delta);
  }

  /** 開場的航行太長了：直接靠岸 */
  skipIntro(): void {
    if (this.phase === 'sailing') this.phaseTime = VOYAGE_TIME;
  }

  /** 停在碼頭之後掉頭再騎一趟：星星全部擺回去、計時歸零 */
  rideAgain(): void {
    if (this.phase !== 'docked' || !this.place) return;
    this.resetRun();
    this.place = { ...this.place, dir: this.place.dir > 0 ? -1 : 1 };
    this.yaw = this.net!.heading(this.place);
    this.setPhase('riding');
  }

  /** 照目前的畫質調整解析度、陰影貼圖和草。都不動到著色器，不會重編 */
  private applyQuality(): void {
    const q = this.quality.level;
    this.renderer.setPixelRatio(this.pixelRatio());
    const { shadow } = this.sun;
    if (shadow.mapSize.x !== q.shadowSize) {
      shadow.mapSize.setScalar(q.shadowSize);
      shadow.map?.dispose();
      shadow.map = null; // 下次畫陰影時照新的大小重建
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.grassland?.setQuality(q);
  }

  private pixelRatio(): number {
    return Math.min(devicePixelRatio, MAX_PIXEL_RATIO) * this.quality.level.scale;
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 直向畫面左右比較窄：視角放寬一點，才看得到路
    this.baseFov = w < h ? FOV + 12 : FOV;
    this.camera.fov = this.phase === 'photo' ? this.view.fov : this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    previewHook.go = null;
    this.renderer.setAnimationLoop(null);
    this.ignoreKeys();
    const materials = new Set<Material>();
    this.scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.geometry.dispose();
      (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) =>
        materials.add(m),
      );
    });
    materials.forEach((m) => m.dispose());
    this.grassland?.dispose();
    this.skin?.dispose();
    this.bugs?.dispose();
    this.timer.dispose();
    this.sky.dispose();
    this.meter.dispose();
    discardCanvas(this.renderer);
  }

  // ---------------------------------------------------------------- 流程

  private setPhase(phase: RidePhase): void {
    // 船靠岸、跳下碼頭才是新的一趟；拍完照還是同一趟（從碼頭再騎由 rideAgain 重新開始）
    if (phase === 'riding' && (this.phase === 'sailing' || this.phase === 'landing'))
      this.resetRun();
    this.phase = phase;
    this.phaseTime = 0;
    if (phase !== 'riding') {
      this.setCanPhoto(false);
      this.setCrab(null);
      this.setPlaza(null);
      this.setShop(false);
      this.setPier(false);
      this.rideSelfie = false;
    }
    this.opts.onPhase(phase);
  }

  private setCanPhoto(can: boolean): void {
    if (can === this.canPhoto) return;
    this.canPhoto = can;
    this.opts.onCanPhoto?.(can);
  }

  /** 腳踏車放上船，船停到外海 */
  private startSailing(): void {
    const { bike, boat } = this;
    if (!bike || !boat) return;
    boat.rotation.y = Math.PI; // 船頭朝島（-z）
    boat.add(bike.root);
    bike.root.position.set(0, BOAT_DECK, 0.15);
    this.setPhase('sailing');
    this.placeBoat(0);
    this.camera.position.copy(boat.position).add(new Vector3(-4, 7, 16));
    this.camTarget.copy(boat.position).add(new Vector3(0, 3, -20));
  }

  /** 從碼頭出發（跳過開場、或船靠岸、腳踏車跳下來之後） */
  private startRiding(): void {
    const { bike, place, net } = this;
    if (!bike || !place || !net) return;
    if (this.boat) this.placeBoat(1);
    this.scene.add(bike.root);
    this.yaw = net.heading(place);
    this.speed = 0;
    this.placeBike(0);
    this.setPhase('riding');
    this.snapCamera();
  }

  /** 開場的航行進度 k（0～1）：船從外海開到碼頭邊 */
  private placeBoat(k: number): void {
    if (!this.boat) return;
    const e = 1 - (1 - k) ** 3;
    this.boat.position.set(
      this.boatHome.x,
      this.boatHome.y,
      this.boatHome.z + VOYAGE_FROM * (1 - e),
    );
  }

  // ---------------------------------------------------------------- 環境音

  /**
   * 每 0.4 秒聽一下四周：離海岸線多近（海浪聲）、附近有幾棵樹（樹葉聲、鳥叫）。
   * 站的位置是鏡頭（拍照時就是騎士的眼睛），0.4 秒一次就夠了，聲音本身會慢慢滑過去
   */
  private listen(dt: number): void {
    this.hearing -= dt;
    if (this.hearing > 0 || !this.opts.onSurroundings || !this.outline.length) return;
    this.hearing = 0.4;
    const { x, z } = this.camera.position;
    const shore = shoreDistance(this.outline, x, z);
    let trees = 0;
    for (const [tx, , tz] of this.trees) {
      const d = Math.hypot(tx - x, tz - z);
      if (d < TREES_HEARD) trees += 1 - d / TREES_HEARD;
    }
    this.opts.onSurroundings({
      sea: 1 - MathUtils.smoothstep(shore, SEA_NEAR, SEA_FAR),
      leaves: Math.min(1, trees / TREES_FULL),
    });
  }

  // ---------------------------------------------------------------- 每一格

  private readonly tick = (time: number): void => {
    if (this.quality.frame(time)) this.applyQuality();
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const t = this.timer.getElapsed();
    this.phaseTime += dt;
    const animate = !this.opts.reducedMotion;
    if (this.cycle.update(dt)) this.applyMood();

    if (this.phase === 'sailing') this.sail();
    else if (this.phase === 'landing') this.land();
    else if (this.phase === 'riding') this.ride(dt);
    else if (this.phase === 'photo') this.lookAround(dt);
    this.standStill(dt);
    this.bike?.tick(dt, animate);
    this.listen(dt);

    if (animate) {
      this.sea?.update(t);
      this.clouds?.update(t);
      this.breeze.update(t);
      this.look.neon.update(t);
      this.look.update(t);
      this.fountain?.update(t, true);
      for (const s of this.spinners) s.obj.rotation[s.axis] = t * SPIN;
    }
    this.tower?.update(dt, animate, this.camera, this.opts.audio ?? (() => null), DRAGON_NEAR);
    this.bobBoat(t, animate);
    const eye = this.phase === 'photo' ? this.camera.position : null;
    if (this.bike)
      this.slimes?.update(t, dt, this.bike.root.position, this.camera.position, eye, animate);
    this.emotes.root.visible = !eye; // 不要拍進照片裡
    this.emotes.update(dt, this.camera, animate);
    if (animate) this.treant?.update(dt);
    if (animate) this.walker?.update(dt);
    if (animate) this.goblin?.update(dt);
    if (animate) this.fish?.update(dt);
    this.watchBugs(dt, !animate);
    this.crabTrip(dt);
    this.footTrip(dt);
    if (this.bike && animate) this.ghosts?.update(dt, t, this.bike.root.position, this.camera);
    if (this.bike && animate) this.rock?.update(dt, this.bike.root.position);
    this.mimic?.update(t, dt, eye);
    this.cave?.update(dt, !!this.mimic?.glowing);
    if (this.bike && animate) {
      this.rack?.update(t, dt, this.bike.root.position);
      this.stall?.update(t, dt, this.bike.root.position);
    }
    // 照寶箱怪自己的動畫時間算（畫面卡的時候牆上的時鐘會跑在牠前面）
    if (this.waitMimic && (this.mimic?.since ?? Infinity) >= MIMIC_SNAP) {
      this.waitMimic = false;
      this.snapping = true;
    }
    this.animateStars(t, dt, animate);
    this.followCamera(dt);
    this.showCrabSign(dt, animate);
    this.mail?.update(dt, this.camera, animate);
    this.followGround();
    if (this.snapping) return this.snapSharp();
    if (this.frames++ % this.quality.level.shadowGap === 0)
      this.renderer.shadowMap.needsUpdate = true;
    this.lights.step();
    this.draw();
    this.emitDragon();
  };

  private draw(): void {
    this.bike?.shade.update(this.renderer.shadowMap.needsUpdate);
    this.renderer.render(this.scene, this.camera);
  }

  /** 路燈的光和草葉只有鏡頭附近有，跟著鏡頭走；跟著龍飛時跟著龍 */
  private followGround(): void {
    const { x, z } = this.flight?.target ?? this.camera.position;
    this.lamps?.follow(x, z);
    if (this.flight) return this.grassland?.follow(x, z);
    const ahead = this.camera.getWorldDirection(this.ahead).setY(0).normalize();
    const reach = GRASS.meadow.tile * MEADOW_AHEAD;
    this.grassland?.follow(x + ahead.x * reach, z + ahead.z * reach);
  }

  /**
   * 車子停下來的時候，龍旁邊掛「跟著龍飛」；邊騎邊掛會分心，直接點龍還是可以。
   * 騎車的鏡頭往下看，塔頂常在畫面外面：龍就在附近、卻沒拍進來的話，按鈕改放底下
   */
  private emitDragon(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const show = this.canPhoto && !this.rideSelfie && this.canFollow;
    const spot = show ? this.tower!.spot(this.camera, w, h) : null;
    this.opts.onDragon?.(spot);
    const near = show && !spot && this.dragonNear();
    if (near === this.overhead) return;
    this.overhead = near;
    this.opts.onOverhead?.(near);
  }

  private dragonNear(): boolean {
    const [a, b] = [this.tower!.dragon!.position, this.bike!.root.position];
    return Math.hypot(a.x - b.x, a.z - b.z) < OVERHEAD;
  }

  /** 拍照的這一格用原本的解析度畫，降了畫質照片也不會糊；拍完再畫一次平常的，畫面才不會閃 */
  private snapSharp(): void {
    const lowered = this.quality.level.scale < 1;
    if (lowered) this.renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.shadowMap.needsUpdate = true;
    this.draw();
    this.snap();
    if (!lowered) return;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.draw();
  }

  private sail(): void {
    const k = Math.min(1, this.phaseTime / VOYAGE_TIME);
    this.placeBoat(k);
    // 一開始霧很濃，開近了才散開，看到整座山
    const fog = this.scene.fog as Fog;
    const clear = MathUtils.smoothstep(k, 0.05, 0.75);
    fog.near = MathUtils.lerp(4, FOG_NEAR, clear);
    fog.far = MathUtils.lerp(30, FOG_FAR, clear);
    fog.color.copy(MIST).lerp(this.sky.fog, clear);
    // 濃霧裡海也要整片白掉；霧散了才留下比天空深一階的遠海
    this.sea?.setDistance(
      MathUtils.lerp(1, this.sky.haze, clear),
      this.sky.glow,
      this.sky.sheen * clear,
    );
    this.clouds?.setOpacity(clear); // 霧散了才看得到雲
    if (k >= 1) {
      this.resetFog();
      // 腳踏車從船上跳下來：記下它現在在世界上的位置
      const { bike, boat } = this;
      if (!bike || !boat) return this.startRiding();
      const from = bike.root.getWorldPosition(new Vector3());
      this.hop = { from, fromYaw: boat.rotation.y };
      boat.remove(bike.root);
      this.scene.add(bike.root);
      this.setPhase('landing');
      this.land();
    }
  }

  private land(): void {
    const { hop, bike, place, net } = this;
    if (!hop || !bike || !place || !net) return;
    const k = Math.min(1, this.phaseTime / HOP_TIME);
    const e = MathUtils.smoothstep(k, 0, 1);
    const [x, y, z] = place.edge.at(place.s);
    bike.root.position.set(
      MathUtils.lerp(hop.from.x, x, e),
      MathUtils.lerp(hop.from.y, y + ROAD_LIFT, e) + Math.sin(k * Math.PI) * 0.9,
      MathUtils.lerp(hop.from.z, z, e),
    );
    this.yaw = hop.fromYaw + wrap(net.heading(place) - hop.fromYaw) * e;
    bike.root.rotation.set(0, this.yaw, 0, 'YXZ');
    if (k >= 1) {
      this.hop = null;
      this.speed = 0;
      this.setPhase('riding');
    }
  }

  private ride(dt: number): void {
    const { net, place, bike } = this;
    if (!net || !place || !bike) return;
    // 騎士不在車上，或正在逛小舖、看牌子
    if (this.crabRide || this.foot || this.atCounter || this.atRack || this.flight) return;

    // 上下坡、踩踏板、阻力、煞車（挑戰模式的踩踏板在 stroke 裡一腳一腳推，吃完星星自己騎回碼頭）
    const pedal = this.isPedaling();
    let a = -DRAG * this.speed - GRAVITY * net.slope(place);
    if (pedal && (this.mode === 'tour' || this.done) && !this.showcase)
      a += PUSH * Math.max(0, 1 - this.speed / V_PEDAL);
    if (this.braking || this.showcase) a -= BRAKE;
    this.speed = MathUtils.clamp(this.speed + a * dt, 0, V_MAX);
    // 停住了、一隻腳已經踩在地上：撐著，不會被坡道拉著慢慢滑下去（才能好好拍照）
    if (!pedal && this.speed < FOOT_DOWN && this.stand > 0.9) this.speed = 0;

    // 前面是死路（碼頭）：自動減速，剛好停在末端
    const ahead = net.nodeAhead(place);
    const remaining = net.remaining(place);
    const deadEnd = net.exits(ahead, place).length === 0;
    if (deadEnd) this.speed = Math.min(this.speed, Math.sqrt(2 * DOCK_BRAKE * remaining) + 0.05);

    const ds = this.speed * dt;
    this.advance(ds);
    bike.roll(ds, pedal && (this.mode === 'challenge' || this.speed < V_PEDAL));
    this.placeBike(dt);
    this.watchFork();
    this.setCanPhoto(this.mode === 'tour' && !this.showcase && this.speed < STILL && !pedal);
    this.setCrab(this.nearCrab() ? 'near' : null);
    this.setPlaza(this.nearPlaza() ? 'near' : null);
    const { edge, s, dir } = this.place!;
    this.setShop(this.canPhoto && this.nearShop(edge.data.name));
    // 換裝面板開著也算停在碼頭；挑戰開始計時就不算了
    const waiting = this.mode === 'tour' || this.lap === null;
    this.setPier(waiting && this.speed < STILL && !pedal && this.nearShop(edge.data.name));
    this.setMailbox(this.nearMailbox());
    this.recorder.add(dt, edge.data.id, s / edge.length, dir, this.speed > STILL);
    this.showSpeed(this.speed);
    if (this.mode === 'challenge') {
      if (!this.showcase) this.tickLap(dt);
      this.eatStars();
    }
    if (deadEnd && net.remaining(this.place!) < 0.02) {
      this.speed = 0;
      this.opts.onSpeed((this.lastKmh = 0));
      this.setPhase('docked');
      this.opts.onTrip?.(this.recorder.finish());
    }
  }

  /** 新的一趟：星星全部擺回去，計時歸零 */
  private resetRun(): void {
    this.recorder = new RouteRecorder();
    this.lap = null;
    this.lastTenths = -1;
    this.done = false;
    this.leg = 0;
    this.starsGot = 0;
    const challenge = this.mode === 'challenge';
    for (const star of this.stars) {
      star.got = false;
      star.pop = 0;
      star.mesh.visible = challenge; // 逛島時路上沒有星星
      star.mesh.scale.setScalar(1);
    }
    this.opts.onLap?.(0, false);
    this.opts.onStars?.(0, challenge ? this.stars.length : 0);
  }

  /** 一動起來就開始計時，吃完全部星星就停 */
  private tickLap(dt: number): void {
    if (this.done) return;
    if (this.lap === null) {
      if (this.speed <= 0) return;
      this.lap = 0;
    }
    this.lap += dt;
    const tenths = Math.floor(this.lap * 10);
    if (tenths !== this.lastTenths) {
      this.lastTenths = tenths;
      this.opts.onLap?.(this.lap, false);
    }
  }

  /** 沿路擺星星：大家共用一個星形和一種材質 */
  private placeStars(): void {
    const shape = new Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.22 : 0.5;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      if (i) shape.lineTo(r * Math.cos(a), r * Math.sin(a));
      else shape.moveTo(r * Math.cos(a), r * Math.sin(a));
    }
    const geometry = new ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 1,
    });
    geometry.center();
    this.stars = starPlaces(this.net!).map((place, i) => {
      const mesh = new Mesh(geometry, this.starLook);
      mesh.visible = this.mode === 'challenge';
      mesh.castShadow = true;
      mesh.position.set(place.at[0], place.at[1] + STAR_UP, place.at[2]);
      this.scene.add(mesh);
      return { place, mesh, phase: i * 1.7, got: false, pop: 0 };
    });
  }

  /** 星星一直轉、上下飄；吃掉的那顆往上彈、變大再消失 */
  private animateStars(t: number, dt: number, animate: boolean): void {
    for (const star of this.stars) {
      const { mesh, place } = star;
      if (!mesh.visible) continue;
      const y = place.at[1] + STAR_UP;
      if (star.got) {
        star.pop += dt;
        const k = Math.min(1, star.pop / STAR_POP);
        mesh.position.y = y + k * 1.2;
        mesh.scale.setScalar(1 + k * 0.8 - k * k * 1.8);
        if (k >= 1) mesh.visible = false;
        continue;
      }
      if (!animate) continue;
      mesh.rotation.y = t * 2.2 + star.phase;
      mesh.position.y = y + Math.sin(t * 2 + star.phase) * 0.12;
    }
  }

  /** 騎過星星就吃掉；吃完最後一顆，成績出爐 */
  private eatStars(): void {
    if (this.done) return;
    const b = this.bike!.root.position;
    for (const star of this.stars) {
      if (star.got) continue;
      const [x, , z] = star.place.at;
      if (Math.hypot(b.x - x, b.z - z) > STAR_HIT) continue;
      star.got = true;
      this.starsGot++;
      this.opts.onStars?.(this.starsGot, this.stars.length);
      if (this.starsGot === this.stars.length) {
        this.done = true;
        this.opts.onLap?.(this.lap ?? 0, true);
      }
    }
  }

  /** 沿路往前 ds；過了路口，挑戰照固定路線，逛島照選好的（沒選就走最直的）接到下一段路 */
  private advance(ds: number): void {
    const net = this.net!;
    let p = this.place!;
    let left = ds;
    while (left > 0) {
      const room = net.remaining(p);
      if (left <= room) {
        p = { ...p, s: p.s + p.dir * left };
        break;
      }
      const node = net.nodeAhead(p);
      const exits = net.exits(node, p);
      if (exits.length === 0) {
        p = { ...p, s: p.dir > 0 ? p.edge.length : 0 };
        break;
      }
      left -= room;
      if (this.mode === 'challenge') {
        const next = this.lapRoute[++this.leg];
        if (!next) return this.headHome();
        p = net.enter(next, 0);
        continue;
      }
      const pick =
        this.fork?.node === node ? this.fork.exits[this.fork.selected] : net.straightest(exits);
      p = net.enter(pick, 0);
    }
    this.place = p;
  }

  /** 挑戰的路線騎完了：接上碼頭那段。本島剛好停在碼頭路口；其他島離得遠，直接換到碼頭前面 */
  private headHome(): void {
    const net = this.net!;
    const { edge, dir } = net.start();
    const joined = net.nodeAhead(this.place!) === net.nodeAhead(net.start());
    const s = Math.min(edge.length, HOMESTRETCH);
    this.place = { edge, s: dir > 0 ? s : edge.length - s, dir: dir > 0 ? -1 : 1 };
    if (joined) return;
    this.yaw = net.heading(this.place);
    this.placeBike(0);
    this.snapCamera();
  }

  /** 逛島快到岔路時告訴畫面有哪些路可以選；過了路口就收起來 */
  private watchFork(): void {
    if (this.mode === 'challenge') return;
    const net = this.net!;
    const p = this.place!;
    const node = net.nodeAhead(p);
    const near = net.remaining(p) < FORK_AHEAD;
    const exits = near ? net.exits(node, p) : [];
    if (exits.length > 1) {
      if (this.fork?.node === node && this.fork.edge === p.edge.data.id) return;
      this.fork = {
        node,
        edge: p.edge.data.id,
        exits,
        selected: exits.indexOf(net.straightest(exits)),
      };
      this.emitFork();
    } else if (this.fork) {
      this.fork = null;
      this.opts.onFork(null);
    }
  }

  private emitFork(): void {
    if (!this.fork) return;
    this.opts.onFork({
      options: this.fork.exits.map((e) => ({
        name: e.name,
        turn: e.turn,
      })),
      selected: this.fork.selected,
    });
  }

  // ---------------------------------------------------------------- 拍照

  /** 按住方向鍵在轉頭、抬頭 */
  private lookAround(dt: number): void {
    const v = this.view;
    v.yaw -= v.turn * TURN * dt;
    v.pitch = MathUtils.clamp(v.pitch + v.tilt * TURN * 0.6 * dt, -PITCH_MAX, PITCH_MAX);
  }

  /** 眼睛的位置：車子的原點往上騎士的頭那麼高（小孩騎小台，眼睛低一點） */
  private eye(out: Vector3): Vector3 {
    if (this.crabRide) return this.crabRide.head(out);
    if (this.foot) return this.foot.head(out);
    const b = this.bike!;
    return out.copy(b.root.position).setY(b.root.position.y + b.eye);
  }

  /** 按快門：照片和量好的內容一起交出去 */
  private snap(): void {
    this.snapping = false;
    const pitch = this.flight
      ? Math.asin(this.camera.getWorldDirection(new Vector3()).y)
      : this.rideSelfie
        ? SELFIE_PITCH
        : this.view.pitch;
    const shot = this.expose(MathUtils.radToDeg(pitch));
    this.bugs?.snapped(this.camera.position);
    this.opts.onSnap?.(shot);
  }

  /**
   * 剛畫好的這一格，把正中間 3:2 那一塊裁成照片（同一格裡讀 canvas，不用 preserveDrawingBuffer），再量裡面有什麼。
   * 畫面比照片寬就裁左右，比較窄（手機直向）就裁上下；畫面上的取景框就是這一塊
   */
  private expose(pitch: number): Snap {
    const gl = this.renderer.domElement;
    const { width: w, height: h } = gl;
    const crop = this.crop();
    const cropW = crop.w * w;
    const cropH = crop.h * h;
    const photo = document.createElement('canvas');
    const [pw, ph] = this.photoSize();
    photo.width = pw;
    photo.height = ph;
    photo
      .getContext('2d')!
      .drawImage(gl, (w - cropW) / 2, (h - cropH) / 2, cropW, cropH, 0, 0, pw, ph);
    const forward = new Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    // 傍晚和清晨，看得到的太陽貼著海面
    const golden = GOLDEN_VIEW[this.cycle.hour];
    const toSun = this.toSun();
    const eye = this.camera.position;
    const sun = MathUtils.radToDeg(forward.angleTo(toSun));
    const measured = this.measure(this.candidates());
    const facts: PhotoFacts = {
      ...measured,
      scenery: golden ? withSun(measured.scenery, golden, sun) : measured.scenery,
      pitch,
      aloft: !!this.flight,
      sun,
      rush: this.slimes?.rush ?? false,
      best: this.spots
        .filter(
          (s) =>
            !this.flight && s.best && Math.hypot(s.best[0] - eye.x, s.best[2] - eye.z) < BEST_R,
        )
        .map((s) => s.id),
    };
    return { photo, facts };
  }

  /** 太陽在哪個方向：傍晚和清晨是貼著海面看得到的那顆，其他時候是光照過來的方向 */
  private toSun(): Vector3 {
    return GOLDEN_VIEW[this.cycle.hour]
      ? sunDisc(this.cycle.now)
      : this.sun.position.clone().sub(this.sun.target.position).normalize();
  }

  /** 蟲看的是騎士：騎太快會嚇跑牠們；下車走路、坐小螃蟹都算安靜 */
  private watchBugs(dt: number, still: boolean): void {
    if (!this.bugs || !this.bike) return;
    const riding = this.phase === 'riding' && !this.foot && !this.crabRide;
    this.bugs.update(
      dt,
      {
        at: (this.foot?.focus ?? this.crabRide?.focus ?? this.bike.root).position,
        speed: riding ? this.speed : 0,
        eye: this.camera.position,
        shooting: this.phase === 'photo',
      },
      this.night,
      still,
    );
  }

  /** 直的拍或橫的拍 */
  setTall(tall: boolean): void {
    this.tall = tall;
  }

  /** 照片的寬、高：橫的 3:2，直的 2:3 */
  private photoSize(): [number, number] {
    return this.tall ? [PHOTO_H, PHOTO_W] : [PHOTO_W, PHOTO_H];
  }

  /** 量照片裡的東西（photo-facts.ts 的物件 ID 圖） */
  private measure(candidates: Candidate[]): Measured {
    return this.meter.measure(this.camera, this.crop(), this.photoSize(), candidates);
  }

  /** 照片佔畫面寬、高的比例：正中間最大的那塊 3:2（直的拍是 2:3） */
  private crop(): { w: number; h: number } {
    const { width: w, height: h } = this.renderer.domElement;
    const [pw, ph] = this.photoSize();
    const cropW = Math.min(w, (h * pw) / ph);
    return { w: cropW / w, h: (cropW * ph) / pw / h };
  }

  /** 本島山洞裡蹲著的寶箱怪（平常蓋著蓋子，就是寶箱）：往洞口（打卡點那邊）撲 */
  private loadMimic(data: RideData): void {
    if (!data.mimic) return;
    const { at, facing } = data.mimic;
    const home = new Vector3(...at);
    // 開始畫之前就要放好：燈的數量一變，全部材質的著色器都得重編，騎到一半畫面會凍住
    if (data.cave) {
      this.cave = new CaveMood(data.cave, this.solids[0]!);
      this.scene.add(this.cave.light);
    }
    void Mimic.load(home, new Vector3(facing[0], 0, facing[1])).then((mimic) => {
      if (this.disposed) return;
      this.mimic = mimic;
      this.cave?.adopt(mimic.root);
      this.scene.add(mimic.root);
    });
  }

  /**
   * 可能入鏡的東西。景點只有一個「看哪裡」的點（look）：用當初明信片的取景推回去，
   * 那個視角剛好框住景點，景點大概就是那個框的一半大
   */
  private candidates(): Candidate[] {
    // 寶箱是真的東西（寶箱怪），用牠自己的形狀量，不用景點的猜法
    const spots = this.spots.filter((spot) => !(this.mimic && spot.id === 'chest'));
    const list: Candidate[] = spots.map((spot) => {
      // 島上有這個景點的物件：照它們真正的形狀量（拍到全貌、被切掉多少才準）
      const parts = this.spotParts.get(spot.id);
      if (parts?.length) return { kind: 'spot', id: spot.id, parts };
      const d = Math.hypot(...spot.cam.map((c, i) => c - spot.look[i]));
      const r = 0.55 * d * Math.tan(MathUtils.degToRad((spot.fov ?? 42) / 2));
      const c = new Vector3(...spot.look);
      return {
        kind: 'spot',
        id: spot.id,
        box: new Box3().setFromCenterAndSize(c, new Vector3(r, r, r).multiplyScalar(2)),
      };
    });
    // 東西會動（小帆船出海），每次照它現在的位置量
    const things: Candidate[] = this.things.map(({ id, parts }) => ({ kind: 'thing', id, parts }));
    const mimic = this.mimic ? [this.mimic.candidate()] : [];
    // 小樹精、石頭怪、街機小螃蟹：算「東西」，各有自己的名字和評語；石頭怪裝成石頭時也認得出來（拍照才會穿幫）
    const monsters: Candidate[] = [
      ...(this.treant ? [{ kind: 'thing' as const, id: 'treant', parts: [this.treant.root] }] : []),
      ...(this.rock
        ? [{ kind: 'thing' as const, id: 'rock_monster', parts: [this.rock.root] }]
        : []),
      ...(this.goblin && !this.goblin.hidden
        ? [{ kind: 'thing' as const, id: 'goblin', parts: [this.goblin.root] }]
        : []),
      ...(this.walker ? [{ kind: 'thing' as const, id: 'robot', parts: [this.walker.root] }] : []),
      ...(this.tower?.dragon
        ? [
            {
              kind: 'thing' as const,
              id: this.tower.dragonJob ? `dragon_${this.tower.dragonJob}` : 'sigiroll_dragon',
              parts: [this.tower.dragon],
            },
          ]
        : []),
    ];
    // 自拍：騎士自己也入鏡
    const rider = this.bike?.riderRoot;
    const fish: Candidate[] = this.fish?.candidates() ?? [];
    const me: Candidate[] =
      (this.selfie || this.rideSelfie) && rider ? [{ kind: 'me', parts: [rider] }] : [];
    return [
      ...list,
      ...things,
      ...mimic,
      ...monsters,
      ...fish,
      ...(this.bugs?.root.visible ? this.bugs.candidates() : []),
      ...(this.slimes?.candidates() ?? []),
      ...me,
    ];
  }

  /** 腳踏車擺到路上：方向跟著路轉，上下坡抬頭低頭，轉彎時往內傾 */
  private placeBike(dt: number): void {
    const { net, place, bike } = this;
    if (!net || !place || !bike) return;
    const [x, y, z] = place.edge.at(place.s);
    const heading = net.heading(place);
    const dyaw = dt ? wrap(heading - this.yaw) * (1 - Math.exp(-dt * 10)) : 0;
    this.yaw = dt ? this.yaw + dyaw : heading;
    // 轉彎的向心加速度 = 速度 × 轉向的角速度。往左轉（yaw 變大）時車身往左（+x）傾，rotation.z 是負的
    const yawRate = dt ? dyaw / dt : 0;
    const targetLean = MathUtils.clamp(-Math.atan((this.speed * yawRate) / 9.8), -0.35, 0.35);
    this.lean += (targetLean - this.lean) * (1 - Math.exp(-dt * 5));
    // 把手跟著彎：彎度 = 轉向的角速度 ÷ 速度（太慢的時候不算，免得原地亂轉）
    bike.setTurn(this.speed > 0.5 ? yawRate / this.speed : 0);
    bike.root.position.set(x, y + ROAD_LIFT, z);
    bike.root.rotation.set(-Math.atan(net.slope(place)), this.yaw, this.lean, 'YXZ');
  }

  /** 停下來（在船上、停在碼頭、騎到一半停住）時一隻腳踩地撐著；一踩踏板就收腳 */
  private standStill(dt: number): void {
    const pedal = this.isPedaling();
    const still =
      this.phase === 'sailing' ||
      (this.phase === 'riding' && !!this.showcase && this.speed < FOOT_DOWN) ||
      this.phase === 'docked' ||
      this.phase === 'photo' ||
      (this.phase === 'riding' && this.speed < FOOT_DOWN && !pedal);
    const k = still ? 1 : 0;
    this.stand += (k - this.stand) * (1 - Math.exp(-dt * (still ? 5 : 9)));
    if (Math.abs(this.stand - k) < 0.002) this.stand = k;
    this.bike?.setStand(this.stand);
  }

  /** 正在踩踏板嗎：逛島是按住；挑戰是剛踩過一腳（曲柄還在轉），或騎完了自己回碼頭。還沒選玩法就不算 */
  private isPedaling(): boolean {
    if (this.mode === 'tour')
      return this.pedaling.key || this.pedaling.pointer || this.pedaling.button;
    if (this.mode === 'challenge')
      return (
        this.done || (!!this.rhythm.foot && performance.now() / 1000 - this.rhythm.at < STROKE_SPIN)
      );
    return false;
  }

  private bobBoat(t: number, animate: boolean): void {
    if (!this.boat || !animate) return;
    this.boat.position.y = this.boatHome.y + Math.sin(t * 1.3) * 0.08;
    this.boat.rotation.z = Math.sin(t * 0.9) * 0.04;
  }

  // ---------------------------------------------------------------- 鏡頭

  /** 斜後方跟拍；航行時跟在船後面，看著前面的島 */
  private desiredCamera(pos: Vector3, look: Vector3): void {
    if (this.phase === 'sailing' && this.boat) {
      pos.copy(this.boat.position).add(new Vector3(-4, 7, 16));
      look.copy(this.boat.position).add(new Vector3(0, 3, -20));
      return;
    }
    const on = this.crabRide?.focus ?? this.foot?.focus;
    const riding = !!on && on === this.walker?.root;
    const b = (on ?? this.bike!.root).position;
    if (riding) return this.crabCamera(b, pos, look);
    const yaw = (this.previewAside ? this.previewYaw() : null) ?? this.yaw;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    if (this.showcase) return this.showcaseCamera(b, fx, fz, pos, look);
    // 跟拍的距離照騎士的身高縮放：小孩騎小台車，鏡頭跟近一點，畫面上才不會變得小小一個
    const k = MathUtils.clamp(this.bike!.eye / CAM_EYE, 0.75, 1.1);
    // 畫面的右邊是車身的 -x
    pos.set(
      b.x - fx * CAM_BACK * k - fz * CAM_RIGHT * k,
      b.y + CAM_UP * k,
      b.z - fz * CAM_BACK * k + fx * CAM_RIGHT * k,
    );
    look.set(b.x + fx * 5, b.y + 1.1 * k, b.z + fz * 5);
    // 許願的時候抬頭看塔頂：骰子飛進洞、D20 狂轉、水柱沖天都在那裡
    if (this.foot && this.fountain?.busy) {
      const c = this.fountain.at;
      const away = new Vector3(b.x - c.x, 0, b.z - c.z).setLength(13);
      // 退到池外、拉高，才看得到塔頂的洞（塔有 5.6 m 高，站在池邊只看得到塔身）
      pos.set(c.x + away.x, c.y + 10, c.z + away.z);
      look.copy(this.fountain.topAt);
    }
  }

  /** 坐小螃蟹：從圓圈對面偏後的地方看著牠繞 */
  private crabCamera(b: Vector3, pos: Vector3, look: Vector3): void {
    const [x, , z] = this.walkerAt!;
    const a = Math.atan2(b.x - x, b.z - z) - CRAB_CAM.behind;
    pos.set(x + Math.sin(a) * CRAB_CAM.r, b.y + CRAB_CAM.up, z + Math.cos(a) * CRAB_CAM.r);
    look.set(b.x, b.y + CRAB_CAM.look, b.z);
  }

  /**
   * 換裝：站在騎士的斜前方（車頭前 3.2、騎士右手邊 2.4）看著他。
   * 看的點往旁邊（或往下）挪一點，騎士就不會被換裝面板擋住。
   * 挑襪子、鞋子時蹲低、靠近一半看著腳，不然腳剛好落在面板後面；挑眼睛、嘴巴時湊近看臉
   */
  private showcaseCamera(b: Vector3, fx: number, fz: number, pos: Vector3, look: Vector3): void {
    // 車身的 +x 在世界座標是 (fz, -fx)；騎士的右手邊是 -x
    // 高度照騎士的頭（小孩矮、大人高），鏡頭才不會對著小孩的頭頂或大人的肚子
    const eye = this.bike?.eye ?? 1.5;
    if (this.showcaseFocus === 'face') {
      pos.set(b.x + fx * 1.75 - fz * 0.75, b.y + eye + 0.1, b.z + fz * 1.75 + fx * 0.75);
      look.set(b.x + fx * 0.05, b.y + eye + 0.02, b.z + fz * 0.05);
      const forward = look.clone().sub(pos).normalize();
      const left = new Vector3(0, 1, 0).cross(forward).normalize();
      if (this.showcase === 'side') look.addScaledVector(left, 0.45);
      else look.y -= 0.42;
      return;
    }
    // 挑鞋襪：蹲低、靠近一半，看著腳（踩在踏板和地上，大約離地 0.3）
    const feet = this.showcaseFocus === 'feet';
    const near = feet ? 0.55 : 1;
    const high = feet ? 0.75 : eye + 0.3;
    pos.set(b.x + (fx * 3.2 - fz * 2.4) * near, b.y + high, b.z + (fz * 3.2 + fx * 2.4) * near);
    look.set(b.x, b.y + (feet ? 0.3 : eye * 0.66), b.z);
    const forward = look.clone().sub(pos).normalize();
    const left = new Vector3(0, 1, 0).cross(forward).normalize();
    if (this.showcase === 'side') look.addScaledVector(left, 0.9 * near);
    else look.y -= feet ? 0.8 : 1.0;
  }

  private followCamera(dt: number): void {
    if (!this.bike) return;
    if (this.flight) {
      this.fly(dt);
      return this.followSun();
    }
    if (this.phase === 'photo') {
      this.selfieBlend = 0;
      return this.eyeCamera(dt);
    }
    if (this.foot && !this.fountain?.busy) return this.walkCamera(dt, this.foot);
    this.walkCamOn = false;
    const pos = new Vector3();
    const look = new Vector3();
    const close = this.atStall || this.atCounter || this.atRack;
    if (this.atStall && this.stall) this.stall.view(pos, look);
    else if (this.atCounter && this.stall)
      this.stall.front(pos, look, this.camera.aspect, this.baseFov);
    else if (this.atRack && this.rack) this.rack.front(pos, look, this.camera.aspect, this.baseFov);
    else {
      this.desiredCamera(pos, look);
      this.keepCameraOut(pos);
    }
    const k = 1 - Math.exp(-dt * (this.phase === 'sailing' || close ? 6 : 3.2));
    // 跟拍鏡頭照常跟著車子（沒在自拍時，從鏡頭現在的位置接著跟）
    if (this.selfieBlend === 0) this.followPos.copy(this.camera.position);
    this.followPos.lerp(pos, k);
    this.camTarget.lerp(look, 1 - Math.exp(-dt * 6));
    this.camera.position.copy(this.followPos);
    this.camera.lookAt(this.camTarget);
    // 邊騎邊自拍：從跟拍鏡頭轉到騎士前面（位置、方向一起慢慢轉，跟著車子走不會落後）
    const to = this.rideSelfie ? 1 : 0;
    const step = dt / RIDE_SELFIE_TURN;
    this.selfieBlend = MathUtils.clamp(this.selfieBlend + (to ? step : -step), 0, 1);
    if (this.selfieBlend > 0) {
      const w = MathUtils.smootherstep(this.selfieBlend, 0, 1);
      this.lookQuat.setFromEuler(
        EYE_EULER.set(SELFIE_PITCH, this.yaw + RIDE_SELFIE_SIDE, 0, 'YXZ'),
      );
      const at = this.eye(new Vector3());
      const back = new Vector3(0, 0, 1).applyQuaternion(this.lookQuat);
      at.addScaledVector(back, this.selfieReach(at, back, dt));
      this.camera.position.lerp(at, w);
      this.camera.quaternion.slerp(this.lookQuat, w);
    }
    this.liftCamera();
    this.zoomTo(this.baseFov, k);
    this.followSun();
    if (this.atCounter && this.stall) this.lookAtCounter(pos, look);
    if (this.atRack) this.standAt(pos, look, RACK_CLEAR);
  }

  /** 下車走路：鏡頭繞著人轉，方向由玩家拖曳（walk-camera.ts） */
  private walkCamera(dt: number, foot: PlazaWalk): void {
    const eye = this.bike!.eye;
    const seated = foot.sitting || foot.seatMoving;
    const focus = foot.position.clone();
    focus.y += eye * (seated ? SIT_LOOK : WALK_LOOK);
    if (!this.walkCamOn) {
      this.walkCamOn = true;
      // 剛下車：從車子後面的鏡頭接過來；許願演完：接回玩家原本的視角
      if (this.walkFresh)
        this.walkCam.start(this.camera, focus, foot.yaw, MathUtils.clamp(eye / CAM_EYE, 0.75, 1.1));
      else this.walkCam.resume(this.camera, focus);
      this.walkFresh = false;
    }
    this.walkCam.update(dt, focus, this.probe, this.camera);
    this.liftCamera();
    foot.focus.visible = this.walkCam.distance > WALK_HIDE;
    this.camera.getWorldDirection(this.camTarget).multiplyScalar(5).add(this.camera.position);
    this.selfieBlend = 0;
    this.zoomTo(this.baseFov, 1 - Math.exp(-dt * 3.2));
    this.followSun();
  }

  /** 從人身上往 to 看，鏡頭最遠放哪裡：前面沒東西擋，旁邊也不會貼著牆 */
  private readonly probe = (from: Vector3, to: Vector3): number => {
    const dir = to.clone().sub(from).normalize();
    let far = this.cameraReach(from, to);
    const at = new Vector3();
    while (far > CAM_SKIN) {
      at.copy(from).addScaledVector(dir, far);
      if (
        at.y >= this.terrain.heightAt(at.x, at.z) + CAM_FLOOR &&
        !this.walls.near(at.x, at.z, at.y - CAM_SKIN, at.y + CAM_SKIN, CAM_SKIN)
      )
        break;
      far -= 0.2;
    }
    return Math.max(CAM_SKIN, far);
  };

  /** 鏡頭不管怎麼來的（跟車時會慢慢追上去），都不能在地面下 */
  private liftCamera(): void {
    const p = this.camera.position;
    p.y = Math.max(p.y, this.terrain.heightAt(p.x, p.z) + CAM_FLOOR);
  }

  /**
   * 拍照：鏡頭飛到騎士的眼睛，朝著 view 的方向看。
   * 自拍時鏡頭退到騎士面前一支自拍棒遠的地方，回頭看著騎士的臉
   */
  private eyeCamera(dt: number): void {
    // 剛舉起相機的那一下要快：按了 📷 還慢慢飄過去，會像在等它載入
    const k = 1 - Math.exp(-dt * (this.phaseTime < RAISE_TIME ? 22 : 7));
    this.lookQuat.setFromEuler(EYE_EULER.set(this.view.pitch, this.view.yaw + Math.PI, 0, 'YXZ'));
    const at = this.eye(new Vector3());
    if (this.selfie) {
      const back = new Vector3(0, 0, 1).applyQuaternion(this.lookQuat); // 從頭往鏡頭的方向
      at.addScaledVector(back, this.selfieReach(at, back, dt));
    }
    this.camera.position.lerp(at, k);
    this.camera.quaternion.slerp(this.lookQuat, 1 - Math.exp(-dt * 12));
    this.zoomTo(this.view.fov, 1 - Math.exp(-dt * 10));
    this.followSun();
  }

  /**
   * 自拍棒伸多長：小孩頭大身體小，離太近就只剩一顆頭，所以只縮一點點。
   * 從頭往鏡頭那邊量，碰到地面、牆、樹就停在它前面，鏡頭才不會鑽進地底或牆裡（縮得快、放得慢）
   */
  private selfieReach(head: Vector3, back: Vector3, dt: number): number {
    const full = SELFIE_ARM * MathUtils.clamp(this.bike!.eye / CAM_EYE, 0.9, 1.1);
    this.selfieProbe -= dt;
    let room = full;
    if (this.selfieProbe <= 0) {
      this.selfieProbe = SELFIE_PROBE;
      this.ray.set(head, back);
      this.ray.camera = this.camera; // 龍打呼的 Z 是永遠面向鏡頭的小圖，沒給鏡頭會出錯
      this.ray.far = full + SELFIE_GAP;
      const hit = this.ray.intersectObjects(this.solids, true).find((h) => h.object.visible);
      if (hit) room = Math.max(SELFIE_MIN, hit.distance - SELFIE_GAP);
      this.selfieArm =
        room < this.selfieArm ? room : this.selfieArm + (room - this.selfieArm) * 0.35;
    }
    return this.selfieArm;
  }

  /** 鏡頭停在 goal 看東西：關掉動態效果就直接到位；車子離鏡頭不到 clear 公尺會擋到，先不畫 */
  private standAt(goal: Vector3, look: Vector3, clear: number): void {
    if (this.opts.reducedMotion && !this.followPos.equals(goal)) {
      this.followPos.copy(goal);
      this.camTarget.copy(look);
      this.camera.position.copy(goal);
      this.camera.lookAt(look);
    }
    this.bike!.root.visible = this.bike!.root.position.distanceTo(goal) > clear;
  }

  /** 站在櫃檯前：停好了就告訴畫面東西在哪裡 */
  private lookAtCounter(goal: Vector3, look: Vector3): void {
    this.standAt(goal, look, COUNTER_CLEAR);
    const settled = !this.atStall && this.camera.position.distanceTo(goal) < 0.04;
    if (!settled) return this.showStall(null);
    this.camera.updateMatrixWorld();
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.showStall(this.stall!.spots(this.camera, w, h));
  }

  /** 視角慢慢變到 fov */
  private zoomTo(fov: number, k: number): void {
    if (Math.abs(this.camera.fov - fov) < 0.01) return;
    this.camera.fov += (fov - this.camera.fov) * k;
    this.camera.updateProjectionMatrix();
  }

  /** 陰影跟著車走 */
  private followSun(): void {
    if (!this.bike) return;
    if (this.flight) {
      this.sun.target.position.copy(SUN_WIDE.center);
      this.sun.position.copy(SUN_WIDE.center).addScaledVector(this.beam, SUN_WIDE.away);
      return;
    }
    const c =
      this.phase === 'sailing' && this.boat
        ? this.boat.position
        : (this.crabRide?.focus ?? this.foot?.focus ?? this.bike.root).getWorldPosition(
            new Vector3(),
          );
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).add(this.beam);
  }

  /**
   * 鏡頭不要鑽進東西裡：從人的頭往鏡頭的方向看，塔和建築擋在中間，就把鏡頭拉到它前面。
   * 塔用一個圓柱算（便宜）；建築用射線（只對建築，不對地形和樹，不然每格太貴）。
   * 樹葉沒擋（鑽進樹葉裡看起來還好）。
   */
  private keepCameraOut(pos: Vector3): void {
    if (this.phase === 'sailing' || this.phase === 'photo' || this.showcase || this.crabRide)
      return;
    const who = this.foot?.focus ?? this.bike?.root;
    if (!who) return;
    const origin = who.getWorldPosition(new Vector3());
    origin.y += 1.3;
    const want = pos.clone();
    const dist = pos.distanceTo(origin);
    if (dist < 0.5 || this.cameraReach(origin, want) >= dist) return;
    // 被擋住了：先換個位置（往上抬、往旁邊繞），找得到沒被擋的就用它，障礙物才不會塞滿畫面
    const turns = [0, 0.5, -0.5, 1, -1, 1.5, -1.5];
    const lifts = [0, 2, 4, 6];
    let best = want;
    let bestReach = -1;
    for (const lift of lifts) {
      for (const turn of turns) {
        const cand = want.clone().sub(origin);
        const c = Math.cos(turn);
        const sn = Math.sin(turn);
        cand.set(cand.x * c - cand.z * sn, cand.y + lift, cand.x * sn + cand.z * c).add(origin);
        const full = cand.distanceTo(origin);
        const reach = this.cameraReach(origin, cand);
        if (reach >= full) {
          pos.copy(cand);
          return;
        }
        const score = reach / full;
        if (score > bestReach) {
          bestReach = score;
          best = cand;
        }
      }
    }
    // 哪裡都被擋：選擋得最少的，拉到障礙物前面
    const dir = best.clone().sub(origin);
    const full = dir.length();
    dir.divideScalar(full);
    pos.copy(origin).addScaledVector(dir, Math.max(0.8, bestReach * full - 0.35));
  }

  /** 從 origin 往 target 看，最遠看得到哪裡（公尺）：塔、樹幹、建築擋住就停在那裡 */
  private cameraReach(origin: Vector3, target: Vector3): number {
    const dir = target.clone().sub(origin);
    const dist = dir.length();
    dir.divideScalar(dist);
    let reach = dist;
    // 塔：半徑 2.9 的圓柱，6.4 m 高（再往上就是塔頂，鏡頭在上面不會鑽進去）
    const at = this.fountain?.at;
    if (at) {
      const ox = origin.x - at.x;
      const oz = origin.z - at.z;
      const a = dir.x * dir.x + dir.z * dir.z;
      const b = 2 * (ox * dir.x + oz * dir.z);
      const c = ox * ox + oz * oz - TOWER_BLOCK_R * TOWER_BLOCK_R;
      const disc = b * b - 4 * a * c;
      if (a > 1e-6 && c > 0 && disc > 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t > 0 && t < reach && origin.y + dir.y * t < at.y + TOWER_BLOCK_H) reach = t;
      }
      // 目標點本身在塔裡面也算擋住
      if (
        Math.hypot(target.x - at.x, target.z - at.z) < TOWER_BLOCK_R &&
        target.y < at.y + TOWER_BLOCK_H
      )
        reach = Math.min(reach, Math.max(0.1, dist - 0.5));
    }
    // 樹幹：圓柱，跟塔一樣算
    const cx0 = Math.floor(origin.x / 8);
    const cz0 = Math.floor(origin.z / 8);
    const span = Math.ceil(dist / 8) + 1;
    for (let gx = cx0 - span; gx <= cx0 + span; gx++) {
      for (let gz = cz0 - span; gz <= cz0 + span; gz++) {
        for (const t of this.trunks.get(`${gx},${gz}`) ?? []) {
          const ox = origin.x - t.x;
          const oz = origin.z - t.z;
          const rr = t.r + 0.3;
          const a = dir.x * dir.x + dir.z * dir.z;
          const b = 2 * (ox * dir.x + oz * dir.z);
          const c = ox * ox + oz * oz - rr * rr;
          const disc = b * b - 4 * a * c;
          if (a < 1e-6 || c <= 0 || disc <= 0) continue;
          const hitT = (-b - Math.sqrt(disc)) / (2 * a);
          if (hitT > 0 && hitT < reach && origin.y + dir.y * hitT < t.y + t.top) reach = hitT;
        }
      }
    }
    reach = this.walls.ray(origin, dir, reach);
    reach = this.terrain.ray(origin, dir, reach);
    // 留一點距離，鏡頭才不會貼在障礙物上
    return reach < dist ? Math.max(0, reach - 0.35) : dist;
  }

  /** 鏡頭擋住的東西：島上除了地形、路、崖壁這種大片的以外，所有固定的物件（樓梯、矮牆、建築、燈柱…） */
  private collectBlockers(root: Object3D, skip: Object3D | undefined): void {
    root.updateWorldMatrix(false, true);
    const box = new Box3();
    root.traverse((o) => {
      if (!(o instanceof Mesh) || o instanceof InstancedMesh || !o.visible) return;
      for (let p: Object3D | null = o; p; p = p.parent) if (p === skip) return;
      if (/^(bld_bike|bld_boat|mob_)/.test(o.name) || /^mob_/.test(o.parent?.name ?? '')) return;
      const index = o.geometry.index;
      const tris = (index ? index.count : o.geometry.attributes['position']!.count) / 3;
      box.setFromObject(o);
      const size = box.getSize(new Vector3());
      if (Math.max(size.x, size.z) > 30 || tris > 60000 || size.y < 0.3) return;
      this.walls.add(o);
    });
  }

  /** 地形的網格（匯出後常被改名，材質名還叫 terrain） */
  private collectLand(root: Object3D): void {
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const material = o.material as { name?: string };
      if (o.name === 'terrain' || material.name === 'terrain') this.terrain.add(o);
    });
    for (const name of ['roads', 'plaza_walk'])
      root.getObjectByName(name)?.traverse((o) => o instanceof Mesh && this.paving.add(o));
  }

  /** 從比 near 高一步的地方往下看，第一個踩得到的表面（泥土、石板、台階）；沒有就是 -Infinity */
  private floorAt(x: number, z: number, near: number): number {
    const from = new Vector3(x, near + STEP_HEAD, z);
    const far = 2 * STEP_HEAD;
    const deep = Math.min(
      ...[this.terrain, this.paving, this.walls].map((grid) => grid.ray(from, DOWN, far)),
    );
    return deep < far ? from.y - deep : -Infinity;
  }

  /** (x, z) 這裡最高的表面：地形或建築 */
  private readonly heightAt = (x: number, z: number): number =>
    Math.max(this.terrain.heightAt(x, z), this.walls.heightAt(x, z));

  /** 人站在 (x, z) 會不會碰到樹幹 */
  private hitsTrunk(x: number, z: number, feet: number, radius: number): boolean {
    const [gx, gz] = [Math.floor(x / 8), Math.floor(z / 8)];
    for (let i = gx - 1; i <= gx + 1; i++)
      for (let j = gz - 1; j <= gz + 1; j++)
        for (const t of this.trunks.get(`${i},${j}`) ?? [])
          if (Math.hypot(x - t.x, z - t.z) < t.r + radius && feet < t.y + t.top) return true;
    return false;
  }

  /** 樹幹的位置和粗細：從樹皮模型的底部量，樹葉不算 */
  private collectTrunks(plants: Object3D): void {
    plants.updateWorldMatrix(false, true);
    const im = new Matrix4();
    const world = new Matrix4();
    const base = new Vector3();
    plants.traverse((obj) => {
      if (!(obj instanceof InstancedMesh)) return;
      const material = obj.material as { name?: string };
      if (!/(Bark|Trunk)$/.test(material.name ?? '')) return;
      const pos = obj.geometry.attributes['position']!;
      obj.geometry.computeBoundingBox();
      const box = obj.geometry.boundingBox!;
      const low = box.min.y + (box.max.y - box.min.y) * 0.12;
      let n = 0;
      let cx = 0;
      let cz = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > low) continue;
        cx += pos.getX(i);
        cz += pos.getZ(i);
        n++;
      }
      if (!n) return;
      cx /= n;
      cz /= n;
      let reach = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > low) continue;
        reach = Math.max(reach, Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz));
      }
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, im);
        world.multiplyMatrices(obj.matrixWorld, im);
        const e = world.elements;
        const scale = Math.hypot(e[0]!, e[1]!, e[2]!);
        if (scale < 1e-6) continue; // 清掉的（縮成 0）
        base.set(cx, box.min.y, cz).applyMatrix4(world);
        const key = `${Math.floor(base.x / 8)},${Math.floor(base.z / 8)}`;
        const list = this.trunks.get(key) ?? [];
        list.push({
          x: base.x,
          z: base.z,
          r: Math.max(0.25, reach * scale),
          y: base.y,
          top: (box.max.y - box.min.y) * scale * 0.5,
        });
        this.trunks.set(key, list);
      }
    });
  }

  private snapCamera(): void {
    const pos = new Vector3();
    this.desiredCamera(pos, this.camTarget);
    this.keepCameraOut(pos);
    this.camera.position.copy(pos);
    this.camera.lookAt(this.camTarget);
  }

  // ---------------------------------------------------------------- 日夜

  /** 照現在的天色調燈光、海、雲、天空。換天色的那十幾秒每一格都會叫，不能在這裡換掉材質或霧 */
  private applyMood(): void {
    const m = this.cycle.now;
    const lit = litOf(m);
    this.look.apply(m, this.hemi, this.sun, SUN_FAR, SUN); // 晚上的光照舊從白天的方向來
    this.beam.copy(this.sun.position).sub(this.sun.target.position);
    this.lights.set(needsLamps(m), !this.drawing);
    this.lamps?.setIntensity(LAMP, lit);
    this.fountain?.setLit(lit);
    this.stall?.setLit(lit);
    this.starLook.emissiveIntensity = MathUtils.lerp(0.5, 1.4, lit); // 晚上星星亮一點
    if (this.bike) {
      this.bike.lamp.intensity = HEADLIGHT * lit;
      this.bike.setTint(riderTint(m));
    }
    this.ghosts?.setTint(riderTint(m));
    this.clouds?.paint(m);
    if (!this.sea) return;
    this.sky.paint(m, this.sea.paint(m));
    if (this.phase === 'sailing' && this.scene.fog) return; // 航行中的霧由 sail() 管
    this.resetFog();
  }

  private resetFog(): void {
    this.scene.fog ??= new Fog(0, FOG_NEAR, FOG_FAR);
    const fog = this.scene.fog as Fog;
    fog.color.copy(this.sky.fog);
    fog.near = FOG_NEAR;
    fog.far = FOG_FAR;
    this.sea?.setDistance(this.sky.haze, this.sky.glow, this.sky.sheen);
    this.clouds?.setOpacity(1);
  }

  // ---------------------------------------------------------------- 操作

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.phase === 'sailing') return this.skipIntro();
    if (this.phase === 'photo') {
      if (e.pointerType === 'mouse' && e.button === 2) return this.opts.onTurn?.();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0 });
      this.pinch = this.spread();
      return;
    }
    if (this.foot) {
      // 下車走路：按住拖曳轉視角
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0 });
      this.pinch = this.spread();
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    if (e.button !== 0) return;
    this.press = this.press
      ? null // 第二根手指：不是點
      : { id: e.pointerId, x: e.clientX, y: e.clientY, at: this.timer.getElapsed(), moved: 0 };
    if (this.mode === 'tour' && !this.flight) this.pedaling.pointer = true;
  };

  /** 記下手指拖了多遠；跟著龍飛的時候，拖曳是繞著龍看 */
  private trace(e: PointerEvent): void {
    const p = this.press;
    if (p?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    p.moved += Math.hypot(dx, dy);
    [p.x, p.y] = [e.clientX, e.clientY];
    if (this.flight && this.phase === 'riding') this.flight.drag(dx, dy);
  }

  /** 短短點一下，點在噗溜、龍或小螃蟹身上嗎 */
  private tapMonster(e: PointerEvent): void {
    const p = this.press;
    this.press = null;
    if (e.type !== 'pointerup' || p?.id !== e.pointerId || p.moved > CLICK_SLOP) return;
    if (this.timer.getElapsed() - p.at > TAP_TIME) return;
    if (this.tapSlime(e) || this.tapCrab(e) || !this.canFollow) return;
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const at = this.tower!.spot(this.camera, width, height);
    if (!at) return;
    const d = Math.hypot(at.x + left - e.clientX, at.y + top - e.clientY);
    if (d < Math.max(at.r, TAP_REACH)) this.followDragon();
  }

  /** 點到附近的小螃蟹（或牠的牌子）：表演一下，牌子閃「請投幣」。有人騎著就是投過了 */
  private tapCrab(e: PointerEvent): boolean {
    const { walker } = this;
    if (!walker || this.phase !== 'riding' || this.crabRide || this.flight) return false;
    if (this.tapOff(e, walker.root, CRAB_TAP) > 1) return false;
    walker.poke();
    this.crabSign?.insertCoin();
    return true;
  }

  /** 點到噗溜：蹦一下，喊自己的名字。好幾隻擠在一起就算最靠近的那隻 */
  private tapSlime(e: PointerEvent): boolean {
    if (!this.slimes || this.phase !== 'riding' || this.flight || this.showcase) return false;
    const floor = this.tower?.floor;
    const [near] = this.slimes.awake
      .map((root) => ({ root, off: this.tapOff(e, root, SLIME_TAP) }))
      .filter(({ root, off }) => {
        return off <= 1 && !floor?.hides(this.camera.position, root.position, SLIME_TAP.up * 2);
      })
      .sort((a, b) => a.off - b.off);
    if (!near) return false;
    this.slimes.poke(near.root);
    this.emotes.say(this.puliu, near.root, SLIME_TAP.up * 2.4);
    this.opts.onPuliu?.();
    return true;
  }

  /** 點的地方離牠多遠：1 以內算點到，太遠或在鏡頭後面是無限大 */
  private tapOff(e: PointerEvent, root: Object3D, tap: typeof CRAB_TAP): number {
    const { camera } = this;
    const at = root.getWorldPosition(new Vector3());
    at.y += tap.up;
    const far = camera.position.distanceTo(at);
    const p = at.project(camera);
    if (far > tap.far || p.z > 1) return Infinity;
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const r = (tap.r * height) / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2)) / far;
    const x = ((p.x + 1) / 2) * width + left;
    const y = ((1 - p.y) / 2) * height + top;
    return Math.hypot(x - e.clientX, y - e.clientY) / Math.max(r, TAP_REACH);
  }

  /** 拍照、下車走路時：一根手指（滑鼠）拖曳轉頭，兩根手指捏合縮放 */
  private readonly onPointerMove = (e: PointerEvent): void => {
    this.trace(e);
    const last = this.touches.get(e.pointerId);
    if (!last || (this.phase !== 'photo' && !this.foot)) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last.x = e.clientX;
    last.y = e.clientY;
    last.moved += Math.hypot(dx, dy);
    if (this.touches.size >= 2) {
      const spread = this.spread();
      const wider = this.pinch ? spread - this.pinch : 0;
      if (this.foot) this.walkCam.zoom(wider * 0.03);
      else this.zoom(wider * 0.08);
      this.pinch = spread;
      return;
    }
    if (this.foot) {
      this.walkCam.drag(dx, dy);
      if (last.moved > CLICK_SLOP) this.learn('look');
      return;
    }
    // 拉近的時候轉慢一點，才對得準。
    // 滑鼠像轉頭：往右拖往右看、往上拖往上看；手指像推畫面（跟手機看全景照片一樣），方向相反
    const k = DRAG_TURN * (this.view.fov / FOV) * (e.pointerType === 'mouse' ? -1 : 1);
    this.view.yaw += dx * k;
    this.view.pitch = MathUtils.clamp(this.view.pitch + dy * k, -PITCH_MAX, PITCH_MAX);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.pedaling.pointer = false;
    this.tapMonster(e);
    const touch = this.touches.get(e.pointerId);
    this.touches.delete(e.pointerId);
    // 滑鼠左鍵點一下（沒拖著轉頭）就是按快門；手指點畫面不拍，手機有大大的快門鈕
    const click = e.type === 'pointerup' && e.pointerType === 'mouse' && e.button === 0;
    if (touch && click && touch.moved < CLICK_SLOP && this.phase === 'photo') this.shutter();
    this.pinch = this.spread();
    if (this.foot && !this.touches.size) this.canvas.style.cursor = 'grab';
  };

  /** 兩根手指之間多遠（不到兩根是 0） */
  private spread(): number {
    const [a, b] = [...this.touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /** 拍照時右鍵是轉直轉橫、走路時右鍵也能拖曳視角，不要跳出瀏覽器的選單 */
  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'photo' || this.foot) e.preventDefault();
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.flight && this.phase !== 'photo') {
      e.preventDefault();
      return this.flight.zoom(-Math.sign(e.deltaY));
    }
    if (this.phase !== 'photo' && !this.foot) return;
    e.preventDefault();
    if (this.foot) return this.walkCam.zoom(-Math.sign(e.deltaY));
    this.zoom(-Math.sign(e.deltaY) * 3);
  };

  /**
   * 拍照時的按鍵：Z、Enter 按快門；方向鍵（WASD）轉頭、抬頭低頭；R F（+ -）拉近拉遠；
   * Esc 和其他沒用到的鍵：問要不要結束拍照。
   * 空白鍵（收起相機直接騎）、V（轉直轉橫）、B（照片書）騎車頁先收走了，不會到這裡
   */
  private photoKey(e: KeyboardEvent, down: boolean): boolean {
    const v = this.view;
    switch (e.code) {
      case 'KeyZ':
      case 'Enter':
      case 'NumpadEnter':
        // 按著不放的自動連發不算，要放開再按一次才拍
        if (down && !e.repeat) this.shutter();
        return true;
      case 'Space':
        return true;
      case 'ArrowUp':
      case 'KeyW':
        v.tilt = down ? 1 : v.tilt === 1 ? 0 : v.tilt;
        return true;
      case 'ArrowDown':
      case 'KeyS':
        v.tilt = down ? -1 : v.tilt === -1 ? 0 : v.tilt;
        return true;
      case 'Escape':
        if (down && !e.repeat) this.opts.onAskLeave?.(false);
        return true;
      case 'ArrowLeft':
      case 'KeyA':
        v.turn = down ? -1 : v.turn === -1 ? 0 : v.turn;
        return true;
      case 'ArrowRight':
      case 'KeyD':
        v.turn = down ? 1 : v.turn === 1 ? 0 : v.turn;
        return true;
      case 'KeyR':
      case 'Equal':
      case 'NumpadAdd':
        if (down) this.zoom(4);
        return true;
      case 'KeyF':
      case 'Minus':
      case 'NumpadSubtract':
        if (down) this.zoom(-4);
        return true;
      default:
        if (isQuietKey(e.code)) return false;
        if (down && !e.repeat) this.opts.onAskLeave?.(true);
        return true;
    }
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    const down = e.type === 'keydown';
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select')) return;
    // 面板開著（小舖、秒數牌、照片書）：按鍵是給面板的，後面的車不要跟著跑
    if (down && target?.closest('dialog')) return;
    if (this.phase === 'photo') {
      // 焦點在按鈕上時，空白鍵、Enter 讓按鈕自己處理；放開按鍵也要處理（不然會一直轉）
      this.pedaling.key = false;
      if (down && target?.closest('button, a') && (e.code === 'Space' || e.code === 'Enter'))
        return;
      if (this.photoKey(e, down)) e.preventDefault();
      return;
    }
    if (this.flight) return; // 車子在原地等，按鍵先不給它
    if (this.foot) {
      // 下車走路：WASD、方向鍵照畫面的方向走（其他鍵交給頁面）
      if (!(e.code in WALK_KEYS)) return;
      if (down) this.walkKeys.add(e.code);
      else this.walkKeys.delete(e.code);
      const held = [...this.walkKeys].map((k) => WALK_KEYS[k]!);
      const axis = (i: 0 | 1) => Math.sign(held.reduce((sum, d) => sum + d[i], 0));
      this.steerFoot(axis(0), axis(1));
      if (!target?.closest('button, a')) e.preventDefault();
      return;
    }
    const challenge = this.mode === 'challenge';
    switch (e.code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        if (down && this.phase === 'sailing') this.skipIntro();
        this.pedaling.key = down && !challenge;
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.braking = down;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        // 挑戰：左腳（按住不放的自動連發不算）；逛島：選岔路
        if (down && challenge && !e.repeat) this.stroke('L');
        else if (down && !challenge) this.steer(-1);
        break;
      case 'ArrowRight':
      case 'KeyD':
        if (down && challenge && !e.repeat) this.stroke('R');
        else if (down && !challenge) this.steer(1);
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
        // 岔路：數字鍵直接選第幾條
        if (down) this.choose(Number(e.code.slice(-1)) - 1);
        break;
      default:
        return;
    }
    // 空白鍵、方向鍵不要捲動頁面（焦點在按鈕上時，空白鍵照常按按鈕）
    if (!target?.closest('button, a')) e.preventDefault();
  };

  /** 切到別的視窗：放開所有按鍵，免得腳一直踩著 */
  private readonly onBlur = (): void => {
    this.pedaling = { key: false, pointer: false, button: false };
    this.braking = false;
    this.view.turn = this.view.tilt = 0;
    this.touches.clear();
    this.walkInput(0, 0);
  };
}

/** 一顆星星：phase 讓每顆轉的角度錯開，pop 是吃掉之後過了多久 */
interface Star {
  place: StarPlace;
  mesh: Mesh;
  phase: number;
  got: boolean;
  pop: number;
}

const MIST = new Color('#dfe9ef');
/** 環境音：離海岸線多近開始聽到海浪、多遠就聽不到；多遠內的樹聽得到、幾棵樹算「滿」 */
const SEA_NEAR = 4;
const SEA_FAR = 45;
const TREES_HEARD = 18;
const TREES_FULL = 5;

/** 離海岸線（多邊形的邊）最近多遠 */
function shoreDistance(outline: [number, number][], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const [ax, az] = outline[i];
    const [bx, bz] = outline[(i + 1) % outline.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
/** 下車走路的按鍵：[往右, 往前] */
const WALK_KEYS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
/** 滑鼠按下到放開拖了不到幾個像素，算「點一下」 */
const CLICK_SLOP = 5;

/** 龍在這麼近以內最大聲，越遠越小聲 */
const DRAGON_NEAR = 26;

const EYE_EULER = new Euler();
/** 陽光離車子多遠 */
const SUN_FAR = 36.8;
/** 車頭燈全亮時多亮 */
const HEADLIGHT = 18;
/** 這種天色拍得到夕陽、日出 */
const GOLDEN_VIEW: Partial<Record<Hour, GoldenView>> = { dusk: 'sunset', dawn: 'sunrise' };
/** 鏡頭看得到多遠（公尺） */
const FAR = 900;
/** 影子的範圍（公尺）：騎車時車子附近一塊；跟著龍飛時整座島（中心、離太陽多遠） */
const SUN_NEAR = { half: 24, far: 90 };
const SUN_WIDE = { half: 105, far: 330, center: new Vector3(0, 5, -32), away: 5 };
/** 算「飛回來時鏡頭要在哪」用的替身（相機看的方向是 -z，跟一般物件相反） */
const HOMING = new PerspectiveCamera();
/** 按下到放開多久以內、手指多大的誤差算點到龍 */
const TAP_TIME = 0.35;
const TAP_REACH = 26;
/** 龍離車子水平多近（公尺），底下就出現「跟著龍飛」 */
const OVERHEAD = 45;

/**
 * 島上的東西：照物件的名字認（Blender 蓋島時取的名字；碼頭每座島都有，叫 dock）。
 * 向日葵的花梗（sunflower_3）和花朵（sunflower_3_head）是分開的物件，算同一朵。
 * 表上沒有的，取名 thing_<名字>（同一種有好幾個就 thing_<名字>_<編號>）也會自動認出來：
 * 字典裡有它的評語就講它的，沒有就先用通用的
 */
const THING_NAMES: [RegExp, Thing][] = [
  [/^(mob|bld)_boat$/, 'boat'],
  [/^bld_bike$/, 'bike'],
  [/^sunflower_f\d+$/, 'sunflower_field'], // 向日葵田
  [/^sunflower_\d+$/, 'sunflower'], // 葉山的部屋旁邊那一圈
  [/^dock$/, 'dock'],
];

const NAMED_THING = /^thing_([a-z0-9]+(?:_[a-z][a-z0-9]*)*)(?:_\d+)?$/;

export function findThings(root: Object3D): { id: string; parts: Object3D[] }[] {
  const found: { id: string; parts: Object3D[] }[] = [];
  const visit = (o: Object3D) => {
    const id =
      THING_NAMES.find(([name]) => name.test(o.name))?.[1] ?? NAMED_THING.exec(o.name)?.[1];
    // 認出來了就不往裡面找（模型有好幾種材質時，裡面的網格會叫 <名字>_1、<名字>_2）
    if (!id) return o.children.forEach(visit);
    const head = root.getObjectByName(`${o.name}_head`);
    found.push({ id, parts: head ? [o, head] : [o] });
  };
  visit(root);
  return found;
}

/**
 * 廣場上的長椅：從島模型找出椅面（木頭色的那種材質），照位置分成一張一張，
 * 各量出中心、長邊方向、長寬和椅面高度。人不能穿過去，走近可以坐。
 */
export function findBenches(root: Object3D, at: Vector3): Bench[] {
  root.updateWorldMatrix(false, true);
  const pts: Vector3[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh) return;
    if ((o.material as { name?: string }).name !== 'r_A0703F') return;
    const pos = o.geometry.attributes['position']!;
    for (let i = 0; i < pos.count; i++) {
      const v = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld);
      if (Math.hypot(v.x - at.x, v.z - at.z) < 14) pts.push(v);
    }
  });
  // 模型是一個個方塊（每個 24 個頂點）：先分成方塊，椅面和椅背的中心很近，併成同一張椅子
  const boxes: Vector3[][] = [];
  for (let i = 0; i < pts.length; i += 24) boxes.push(pts.slice(i, i + 24));
  const center = (g: Vector3[]) => ({
    x: g.reduce((a, v) => a + v.x, 0) / g.length,
    z: g.reduce((a, v) => a + v.z, 0) / g.length,
  });
  const groups: Vector3[][] = [];
  for (const box of boxes) {
    const c = center(box);
    const g = groups.find((list) => {
      const d = center(list);
      return Math.hypot(d.x - c.x, d.z - c.z) < 1.8;
    });
    if (g) g.push(...box);
    else groups.push([...box]);
  }
  return groups
    .filter((g) => g.length >= 24)
    .map((g) => {
      const n = g.length;
      const cx = g.reduce((a, v) => a + v.x, 0) / n;
      const cz = g.reduce((a, v) => a + v.z, 0) / n;
      let sxx = 0;
      let szz = 0;
      let sxz = 0;
      for (const v of g) {
        sxx += (v.x - cx) ** 2;
        szz += (v.z - cz) ** 2;
        sxz += (v.x - cx) * (v.z - cz);
      }
      const angle = 0.5 * Math.atan2(2 * sxz, sxx - szz);
      const ax = Math.cos(angle);
      const az = Math.sin(angle);
      let hl = 0;
      let hw = 0;
      let top = -Infinity;
      for (const v of g) {
        hl = Math.max(hl, Math.abs((v.x - cx) * ax + (v.z - cz) * az));
        hw = Math.max(hw, Math.abs(-(v.x - cx) * az + (v.z - cz) * ax));
        top = Math.max(top, v.y);
      }
      return { x: cx, z: cz, ax, az, hl, hw, seatY: top };
    });
}
