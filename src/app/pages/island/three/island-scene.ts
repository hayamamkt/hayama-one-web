import {
  ACESFilmicToneMapping,
  Color,
  CurvePath,
  DirectionalLight,
  Fog,
  HemisphereLight,
  LineCurve3,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  QuadraticBezierCurve3,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BUILDINGS, type BuildingId } from '../../../core/site/island';
import { MailPost } from '../../../shared/three/mail-post';
import type { XZ } from '../../../shared/three/geometry';
import { Gulls } from './gulls';
import type { Hour } from '../../../core/site/daylight';
import { castsShadow, LAMP, Look } from '../../../shared/three/look';
import { LightSwitch } from '../../../shared/three/light-switch';
import { litOf, needsLamps, SkyCycle, SUN } from '../../../shared/three/sky-cycle';
import { canvasAlive, discardCanvas, shrinkCanvas } from '../../../shared/three/canvas-care';
import type { DiceStall } from '../../ride/three/dice-stall';
import { Quality } from '../../../shared/three/quality';
import { LampPool } from '../../../shared/three/lamp-pool';
import { fitHeight, loadMob } from '../../../shared/three/mob-loader';
import type { RiverMouth } from '../../../shared/three/river-mouth';
import { Sea } from '../../../shared/three/sea';
import { Clouds } from '../../../shared/three/clouds';
import { Breeze } from '../../../shared/three/breeze';
import { DiceFountain } from '../../../shared/three/dice-fountain';
import { CaveMood, type CaveMouth } from '../../../shared/three/cave-mood';
import { Footing, realRocks } from '../../../shared/three/footing';
import { Grassland } from '../../../shared/three/grassland';
import { IslandSkin } from '../../../shared/three/island-skin';
import { growSunflowers } from '../../../shared/three/sunflower';
import type { GrassMask } from '../../../shared/three/meadow';
import {
  type AudioOut,
  type DragonSpot,
  PERCHED_BOX,
  SigirollTower,
} from '../../../shared/three/sigiroll-tower';
import { type CameraPose, DragonFollow, poseOf } from '../../../shared/three/dragon-follow';
import { CrabSign } from '../../../shared/three/crab-sign';
import { Emotes, type PuliuWords } from '../../../shared/three/emotes';
import { HOME_SHOP, onPierFloor, PIER_KEEP_OUT, RENTAL } from '../../ride/three/koko-spot';
import { Sky } from '../../ride/three/sky';
import { ANGER, KingVisit, Pokes } from './king-visit';
import { Slime } from './slime';
import { GOBLIN_OPEN } from '../../../core/site/bone-store';
import { BoneSacks } from '../../../shared/three/bone-sack';
import { buildBurrows, TUNNEL } from '../../../shared/three/burrow';
import { Goblin } from '../../../shared/three/goblin';
import { Treant } from '../../../shared/three/treant';
import { Walker, type WalkerPath } from '../../../shared/three/walker';
import { type FishRiver, RiverFish } from '../../../shared/three/river-fish';
import { RockMonster } from '../../../shared/three/rock-monster';
import { Wind } from './wind';

/**
 * 首頁的 3D 島。模型由 tools/blender/build_island.py 在 Blender 裡生成：
 * - /models/island.glb          地形、路、建築（平滑的一般 3D，帶法線，meshopt 壓縮）
 * - /models/island.plants.glb   樹、花、灌木（GPU instancing）
 * - /models/island.json         海岸線、小路、建築與路燈位置（海的顏色與小地圖都靠它）
 * 同一座島也是騎腳踏車逛的本島（路網在 /models/ride/home.json，見 ride-scene.ts）。
 *
 * 島從原本的 33 × 30 放大過（建築放大 scale 倍，地面放大更多），鏡頭、平移範圍、霧、陰影都照
 * 島的大小（reach：海岸最遠的 x 跟原本那座小島比）算。
 *
 * 這裡只負責：打光、海、鏡頭、點選、夜晚、讓小東西動起來。純 Three.js，不依賴 Angular。
 * 海（sea.ts）、材質與日夜（look.ts）跟出海騎車的島共用。
 */

export interface IslandData {
  outline: XZ[];
  /** 山腳的範圍（小地圖畫山用） */
  mountain: XZ[];
  /** 河的中線（從山腰到海） */
  river: XZ[];
  paths: XZ[][];
  plaza: { x: number; z: number; r: number };
  buildings: Record<BuildingId, { x: number; z: number; y: number; r: number }>;
  anchors: Record<BuildingId, [number, number, number]>;
  lamps: [number, number, number][];
  /** 碼頭末端 */
  dock: XZ;
  /** 史萊姆散步的路線（閉合曲線上的點） */
  slimeWalk: [number, number, number?][];
  /** 稻草人站的位置 [x, y, z] */
  scarecrow: [number, number, number];
  /** 電玩館大招牌打在地上的燈 [x, y, z] */
  neonLight: [number, number, number];
  /** 建築、樹、路燈放大了幾倍（沒有就是 1） */
  scale?: number;
  /** 草地遮罩圖（island.grass.png）蓋住的範圍 */
  grass?: GrassMask;
  /** 街機小螃蟹在電玩館前面繞圈的地方 */
  walker?: WalkerPath;
  /** 河裡的魚游的河段 [x, 水面高度, z, 水道半寬] */
  fish?: FishRiver;
  /** 河口的水邊 */
  mouth?: RiverMouth;
  /** 山背面的山洞：洞口和朝外的方向 */
  cave?: CaveMouth;
}

/** 左下角的卡片：上緣離畫面底多高、右緣在哪（px） */
export interface Cover {
  height: number;
  right: number;
}

/** 標籤位置：相對畫面的百分比 */
export type Anchors = Record<BuildingId, { x: number; y: number }>;

/** 鏡頭看著哪裡、朝哪個方向（給小地圖） */
export interface View {
  x: number;
  z: number;
  /** 視線方向在 xz 平面上的角度：atan2(dx, dz) */
  heading: number;
}

/** 場景往外通知的事；換頁回來重新接上時可以換一組 */
export interface IslandSceneHandlers {
  /** 點到建築送出它的 id；點到空地（不是拖曳）送出 null */
  onPick: (id: BuildingId | null) => void;
  onAnchors: (anchors: Anchors) => void;
  onView: (view: View) => void;
  /** 龍在畫面上的哪裡（每一格）；現在不能跟著飛、看不到牠是 null */
  onDragon: (spot: DragonSpot | null) => void;
  /** 開始跟著龍飛、飛回來看整座島了 */
  onAloft: (aloft: boolean) => void;
  /** 噗溜被點到，要喊一聲；asleep 是說夢話 */
  onPuliu: (asleep: boolean) => void;
}

export interface IslandSceneOptions extends IslandSceneHandlers {
  reducedMotion: boolean;
  /** 島的模型下載了多少（0～1）；伺服器沒給檔案大小就不會呼叫 */
  onProgress?: (ratio: number) => void;
  /** 龍的聲音從這裡出去（網站音效的總音量） */
  audio?: AudioOut;
}

const MODEL_URL = '/models/island';
/** 首頁的草地：整島鋪草皮；鏡頭最近也有 20 公尺遠，草皮厚一點、草葉鋪大一點 */
const GRASS = {
  turf: { thickness: 0.18, shells: 8, density: 9 },
  meadow: { count: 60000, tile: 60, height: 0.3, width: 0.07 },
};
const FOV = 30;
/** 鏡頭看得到多遠（公尺） */
const FAR = 1800;
/** 太陽、月亮離島中心多遠（原本那座小島的尺寸，用的時候乘上 reach） */
const SUN_FAR = 36.8;

/** 原本那座小島海岸最遠的 x：島放大幾倍（reach）跟它比 */
const BASE_REACH = 18.2;
/** 以下是原本那座小島的尺寸，用的時候乘上 reach（地面）或 scale（建築）：
 * 鏡頭看的中心（比島的中心往前一點）、能平移多遠、橫向要看得到多寬、鏡頭的遠近 */
const HOME_AHEAD = 0.9;
const HOME_Y = 1.4;
const PAN_LIMIT = 13;
const FIT_HALF = 13.5;
const DISTANCE = { min: 58, max: 80 };
const SCARECROW_HEIGHT = 2.4;
/** 首頁的鏡頭很遠：離龍這麼近以內都是最大聲，全景時還聽得到一點 */
const DRAGON_NEAR = 90;
const DRAGON_LABEL_UP = 4.5;
/** 選到建築時鏡頭拉近：離建築最多這麼遠（選取圈半徑的倍數），但不會比 FOCUS_MIN 更近 */
const FOCUS_BY_RING = 14;
const FOCUS_MIN = 40;
/** 直向畫面上面的標題和按鈕大約佔多高（畫面高度的比例）：看的中心往下讓一半 */
const TOP_BAR = 0.14;
/** 一開始鏡頭從哪個方向看島 */
const HOME_VIEW = new Vector3(0, 30, 40);
/** 剛上島時，牽車的地方離歡迎卡、畫面邊緣至少幾 px；最多為它挪畫面寬的幾成 */
const PIER_ROOM = 70;
const PIER_SHIFT = 0.24;
/** 跟著龍飛時不用讓開卡片 */
const NO_SHIFT = new Vector2();
/** 鏡頭平移時，離最遠的建築再多留這麼遠（建築才點得到、看得到正中間） */
const PAN_MARGIN = 4;
/**
 * 出海的航線：船停在碼頭旁邊、離棧板不到半格，原地掉頭船頭船尾都會掃到碼頭。
 * 所以先照原本的船頭方向直直開 DEPART_CLEAR（船尾過了碼頭末端），再用一段弧線慢慢轉向外海
 */
const DEPART_CLEAR = 3.5;
const DEPART_BEND = 4;
const DEPART_FAR = 45;
/** 出海：加速度、整段幾秒（開到大約 40 遠） */
const DEPART_ACCEL = 9;
const DEPART_TIME = 3.0;
/** 路燈真的打光的只有離鏡頭最近的這幾根（見 LampPool） */
const LAMP_LIGHTS = 6;
/** 鏡頭沒在動時，海浪、海鷗這些小動畫每秒畫幾格就好（動起來時照螢幕更新率） */
const IDLE_FPS = 30;
/** 陰影貼圖幾格才重畫一次：會動的影子（海鷗、骰子、樹）都很慢，看不出差別 */
const SHADOW_EVERY = 3;
/** 畫面解析度最多是螢幕像素的幾倍：Retina 上 2 倍要畫 4 倍像素，1.5 倍肉眼幾乎分不出來 */
const MAX_PIXEL_RATIO = 1.5;
/** 跟著龍飛時的視角（度）；直向畫面放寬一點，左右才看得到翅膀 */
const FLY_FOV = 50;
const FLY_FOV_TALL = 62;
/** 天上的霧（跟騎車頁一樣）、遠方花幾秒換過去 */
const SKY_FOG = { near: 90, far: 420 };
const SKY_FADE = 1.6;
/** 按下到放開，手指（滑鼠）一路上移動不到幾 px 才算點，不然是在轉島 */
const TAP_SLOP = 6;
/** 怪物在全景裡很小：離牠幾 px 以內都算點到（滑鼠、手指） */
const REACH_MOUSE = 14;
const REACH_TOUCH = 24;
/** 雲：幾朵、離島中心多遠、多高、多大（都是島半徑的倍數） */
const CLOUDS = { count: 14, inner: 1.2, outer: 1.7, low: 0.12, high: 0.3, size: 0.06 };

/** 碼頭邊的東西不在島的模型裡（pier-decor.ts）：選取圈和標籤的位置寫在這裡 */
const PIER_PLACES = {
  buildings: {
    shop: { x: HOME_SHOP.at.x, z: HOME_SHOP.at.z, y: 1.1, r: 2.8 },
    rental: { x: RENTAL.at.x, z: RENTAL.at.z, y: RENTAL.at.y, r: 3.4 },
  },
  anchors: { shop: [-37, 3.6, 43.4], rental: [-45.6, 4, 34.9] },
} as const;
/** 部屋門口停的是我自己的腳踏車：點它算點到部屋 */
const OWNERS: Readonly<Record<string, BuildingId>> = { bld_bike: 'blog' };

/** 點得到的怪物：站在哪、多高（公尺）、被點到怎樣 */
interface Pokable {
  root: Object3D;
  height: number;
  poke: () => void;
}

export class IslandScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly quality = new Quality();
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, FAR);
  private readonly controls: OrbitControls;
  private readonly timer = new Timer();
  private readonly raycaster = new Raycaster();

  private readonly hemi = new HemisphereLight();
  private readonly sun = new DirectionalLight();
  private lamps: LampPool | null = null;
  private neonLight: PointLight | null = null;
  private readonly lights: LightSwitch;
  private readonly look = new Look();
  private sea: Sea | null = null;
  private clouds: Clouds | null = null;
  private ring: Mesh | null = null;

  private data: IslandData | null = null;
  private pickables: Object3D[] = [];
  private readonly mobs: {
    dice?: Object3D;
    boat?: Object3D;
  } = {};
  private diceY = 0;
  /** 島比原本那座小島大幾倍（地面）、建築放大幾倍；鏡頭看的中心 */
  private reach = 1;
  private scale = 1;
  private readonly home = new Vector3(0, HOME_Y, 0.4);
  /** 看島的距離是照多寬的畫面算的 */
  private viewAspect = 0;
  /** 看的點最多能離 home 多遠：至少原本的 PAN_LIMIT，而且每棟建築都要搆得到 */
  private panLimit = PAN_LIMIT;
  /** 左下角的卡片蓋住哪裡（頁面告訴我們）。整個畫面往右、往上讓開幾 px：
   * shift 每一格慢慢追上目標（shiftGoal），鏡頭不會跳一下 */
  private cover: Cover = { height: 0, right: 0 };
  private readonly shift = new Vector2();
  private readonly shiftGoal = new Vector2();
  /** 還沒選過任何建築：左下角是歡迎卡 */
  private greeting = true;
  /** 看整座島時鏡頭離中心多遠 */
  private homeDistance = DISTANCE.min;
  private boatY = 0;
  /** 小帆船停在碼頭的位置和方向（出海開走之後，回到首頁要放回來） */
  private boatHome: { x: number; z: number; yaw: number } | null = null;
  /** 出海：小帆船開離碼頭；開遠了 done 告訴首頁可以換頁 */
  private departure: { t: number; route: CurvePath<Vector3>; done: () => void } | null = null;
  private slime: Slime | null = null;
  /** 西羅來的怪物：躲在大樹後面的小樹精、裝成石頭的石頭怪 */
  private treant: Treant | null = null;
  private diceStall: DiceStall | null = null;
  private stallSign: readonly string[] = [];
  private rock: RockMonster | null = null;
  /** 到處亂走、幫龍清骨頭的哥布林 */
  private goblin: Goblin | null = null;
  /** 電玩館前面繞圈的街機小螃蟹 */
  private walker: Walker | null = null;
  /** 牠頭上的牌子，和被點到時寫的字 */
  private crabSign: CrabSign | null = null;
  private crabCoin = '';
  private puliu: PuliuWords = { awake: '', asleep: '' };
  private fish: RiverFish | null = null;
  private gulls: Gulls | null = null;
  /** 廣場中央的噴水骰塔 */
  private fountain: DiceFountain | null = null;
  /** 希戟羅之塔和住在上面的龍 */
  private tower: SigirollTower | null = null;
  private mail: MailPost | null = null;
  private mailWord = '';
  private hasMail: boolean | null = null;
  private readonly wind = new Wind();
  private readonly breeze = new Breeze();
  private grassland: Grassland | null = null;
  private skin: IslandSkin | null = null;

  private readonly sky = new SkyCycle();
  /** 天黑了：島民回去睡覺、充電 */
  private night = false;
  private selected: BuildingId | null = null;
  /** 鏡頭飛到選到的建築：看的點從 from 到 to，離它的距離從 fromDist 拉近到 toDist */
  private flight: {
    from: Vector3;
    to: Vector3;
    t: number;
    fromDist: number;
    toDist: number;
  } | null = null;
  private dirty = true;
  /** 上一次真的畫出來的時間（毫秒）、畫了幾格（陰影隔幾格才重畫） */
  private lastFrame = 0;
  private frames = 0;
  private lastView = '';
  private disposed = false;
  /** 按著的手指（滑鼠）：從哪裡按下、一路上移動了多遠；同時有兩指就不算點 */
  private press: { id: number; x: number; y: number; moved: number } | null = null;
  private readonly fingers = new Set<number>();
  /** 怪物被點到時頭上冒的小圖；連戳史萊姆幾下、大噗溜王 */
  private readonly emotes = new Emotes();
  private readonly pokes = new Pokes();
  private king: Promise<KingVisit | null> | null = null;
  private kingHere: KingVisit | null = null;
  /** 跟著龍飛的鏡頭，和起飛前看島的角度（下車要回到這裡） */
  private follow: DragonFollow | null = null;
  private before: CameraPose | null = null;
  /** 天上看得到的天空；遠方換成天上的樣子幾成（0 是看島） */
  private readonly heaven = new Sky();
  private aloft = 0;
  /** 開始畫了：從這裡開始，燈要先在背景準備好才能開 */
  private drawing = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private opts: IslandSceneOptions,
  ) {
    // WebGL 建不起來會在這裡丟例外，外殼接到會再試一次，不行就放照片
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

    this.lights = new LightSwitch(this.renderer, this.scene, this.camera, (on) => {
      this.lamps?.show(on);
      if (this.neonLight) this.neonLight.visible = on;
    });

    this.sun.position.copy(SUN).multiplyScalar(SUN_FAR);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    Object.assign(this.sun.shadow.camera, {
      left: -22,
      right: 22,
      top: 22,
      bottom: -22,
      near: 5,
      far: 80,
    });
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      minPolarAngle: 0.45,
      maxPolarAngle: 1.08,
      screenSpacePanning: false,
      rotateSpeed: 0.6,
      zoomSpeed: 0.8,
    });
    this.controls.target.copy(this.home);
    this.camera.position.copy(HOME_VIEW).add(this.home);
    this.controls.addEventListener('change', () => this.clampTarget());
    this.controls.addEventListener('start', () => (this.flight = null));

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.heaven.mesh.visible = false;
    this.scene.add(this.emotes.root, this.heaven.mesh);
  }

  /** 載入模型與資料。完成前什麼都不畫，外殼會擋著載入畫面 */
  async load(): Promise<IslandData> {
    const dataPromise = fetch(`${MODEL_URL}.json`).then((r) => {
      if (!r.ok) throw new Error(`island.json ${r.status}`);
      return r.json() as Promise<IslandData>;
    });
    // 島民載入失敗不影響島本身
    const optional = <T>(what: string, p: Promise<T>) =>
      p.catch((err: unknown) => (console.warn(`${what}沒來`, err), null));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // 模型用 gltfpack 壓縮過
    // 島分兩個檔：地形與建築、樹和花（GPU instancing）。進度條算兩個檔加起來
    const loaded = [0, 0];
    const total = [0, 0];
    const progress = (i: number) => (e: ProgressEvent) => {
      if (!e.lengthComputable || !e.total) return;
      loaded[i] = e.loaded;
      total[i] = e.total;
      if (total[0] && total[1])
        this.opts.onProgress?.((loaded[0] + loaded[1]) / (total[0] + total[1]));
    };
    const [gltf, plants, data, slime, scarecrow, skin, towers] = await Promise.all([
      loader.loadAsync(`${MODEL_URL}.glb`, progress(0)),
      loader.loadAsync(`${MODEL_URL}.plants.glb`, progress(1)),
      dataPromise,
      optional(
        '史萊姆',
        dataPromise.then((d) => Slime.load(d.slimeWalk, [d.scarecrow[0], d.scarecrow[2]])),
      ),
      optional('稻草人', loadMob('scarecrow')),
      IslandSkin.load(),
      SigirollTower.load(),
    ]);
    if (this.disposed) return (skin?.dispose(), data);
    this.skin = skin;
    Object.assign(data.buildings, PIER_PLACES.buildings);
    Object.assign(data.anchors, PIER_PLACES.anchors);
    this.data = data;
    this.fitIsland(data);

    const root = gltf.scene;
    this.tower = SigirollTower.install(towers, root, plants.scene, data.outline);
    this.tower?.setNight(this.night);
    // 標籤和入口按鈕抬高，不要蓋住塔頂的龍
    if (this.tower) data.anchors.sigiroll[1] += DRAGON_LABEL_UP;
    const ids = new Set<string>(BUILDINGS.map((b) => b.id));
    root.traverse((obj) => {
      const id = OWNERS[obj.name] ?? /^bld_([a-z]+)/.exec(obj.name)?.[1];
      if (id && ids.has(id)) obj.userData['building'] = id;
    });
    growSunflowers(root);
    this.look.mouth = data.mouth;
    this.look.adopt(root, (mesh) => mesh.name !== 'terrain' && castsShadow(mesh));
    this.look.adopt(plants.scene);
    skin?.paveRoads(root);
    skin?.dressRocks(plants.scene);
    skin?.dressCliffs(this.breeze);
    this.breeze.adopt(root, plants.scene);
    this.look.lineUp(root, data.lamps);
    if (data.cave) new CaveMood(data.cave, root); // 換好材質就好，洞裡一直是暗的
    this.scene.add(root, plants.scene);
    this.fountain = DiceFountain.install(root, plants.scene, data.paths);
    const fx = this.fountain;
    const tower = this.tower;
    this.grassland = await Grassland.load(
      `${MODEL_URL}.grass.png`,
      data.grass,
      GRASS,
      this.breeze,
      (x, z) => !!fx?.clears(x, z) || !!tower?.clears(x, z) || onPierFloor(x, z),
    );
    if (this.disposed) return data;
    if (this.grassland) this.scene.add(...this.grassland.meshes);
    this.pickables = [];
    root.traverse((obj) => {
      // 塔頂龍的盒子不算：點龍是跟著牠飛，點塔身才是塔
      if (obj instanceof Mesh && obj.name !== PERCHED_BOX && this.buildingOf(obj))
        this.pickables.push(obj);
    });
    this.placeMail();

    this.mobs.dice = root.getObjectByName('bld_sigiroll_dice');
    this.diceY = this.mobs.dice?.position.y ?? 0;
    this.slime = slime;
    if (slime) {
      slime.setNight(this.night, true);
      this.scene.add(slime.root);
    }
    if (scarecrow) {
      // 大約一個半史萊姆高、比房子矮一截
      fitHeight(scarecrow, SCARECROW_HEIGHT * this.scale);
      scarecrow.position.set(...data.scarecrow);
      this.scene.add(scarecrow);
      this.wind.addStiff(scarecrow);
    }
    root.traverse((obj) => {
      if (/^sunflower_f?\d+$/.test(obj.name)) this.wind.addSunflower(obj);
    });
    this.addMonsters(root, plants.scene, skin);
    this.addWalker(data);
    if (GOBLIN_OPEN) void this.addGoblin(data);
    void this.addPierDecor();
    if (data.fish?.length) {
      this.fish = new RiverFish(data.fish, this.opts.reducedMotion);
      this.scene.add(...this.fish.roots);
    }
    void this.tower?.addDragon(this.look, () => this.applyMood());
    const bigTree = root.getObjectByName('bigtree');
    if (bigTree) this.wind.addTree(bigTree);
    this.mobs.boat = root.getObjectByName('bld_boat');
    this.boatY = this.mobs.boat?.position.y ?? 0;
    if (this.mobs.boat) {
      const { position: p, rotation: r } = this.mobs.boat;
      this.boatHome = { x: p.x, z: p.z, yaw: r.y };
    }
    const gull = root.getObjectByName('mob_gull');
    if (gull) {
      // 海鷗要閃開的：房子（含頂上的骰子）和大樹。小帆船不算，海鷗晚上就停在它旁邊的木樁上
      root.updateWorldMatrix(false, true);
      const blockers = root.children.filter((o) => /^bld_(?!boat)|^bigtree$/.test(o.name));
      this.gulls = new Gulls(gull, data.dock, blockers);
      this.gulls.setNight(this.night, true);
      this.scene.add(...this.gulls.roots);
    }

    this.lamps = new LampPool(
      data.lamps.map(([x, y, z]) => [x, y - 0.2 * this.scale, z]),
      LAMP_LIGHTS,
      7.5 * this.scale,
    );
    this.scene.add(...this.lamps.objects);
    this.neonLight = new PointLight('#ff3fa4', 0, 10 * this.scale, 2);
    this.neonLight.position.set(...data.neonLight);
    this.look.neon.addLight(this.neonLight, 'ff3fa4', 16);
    this.scene.add(this.neonLight);

    const sea = Math.ceil(70 * this.reach);
    this.sea = new Sea(data.outline, sea, Math.min(200, Math.ceil(125 * this.reach)), data.mouth);
    this.sea.seabed(root);
    this.scene.add(this.sea.surface, this.sea.floor);
    // 雲飄在島外的海上，從上面看下來不會擋到建築
    const r = Math.max(...data.outline.map(([x, z]) => Math.hypot(x, z)));
    this.clouds = new Clouds({
      count: CLOUDS.count,
      inner: r * CLOUDS.inner,
      outer: r * CLOUDS.outer,
      low: r * CLOUDS.low,
      high: r * CLOUDS.high,
      size: r * CLOUDS.size,
    });
    this.scene.add(this.clouds.root);
    this.buildRing();
    this.applyMood();
    this.placeRing(this.selected);
    this.applyQuality();
    this.resize();
    this.timer.connect(document);
    this.drawing = true;
    this.renderer.setAnimationLoop(this.tick);
    return data;
  }

  /** 換頁離開首頁：停下來但不拆掉，回來時接回去就好，不用重新載入 */
  pause(): void {
    this.land();
    this.renderer.setAnimationLoop(null);
    shrinkCanvas(this.renderer, this.sun);
  }

  get alive(): boolean {
    return canvasAlive(this.renderer);
  }

  /** 回到首頁：換上新的一組通知對象，重新開始畫，並馬上送出標籤位置 */
  resume(handlers: IslandSceneHandlers): void {
    this.opts = { ...this.opts, ...handlers };
    this.dockBoat();
    this.lastView = '';
    this.dirty = true;
    this.quality.restart();
    this.renderer.shadowMap.needsUpdate = true; // 小帆船放回碼頭了
    this.resize();
    this.emitView();
    if (!this.data) return;
    this.tick(performance.now()); // 馬上畫一格，換頁的過場才不會先看到空的
    this.renderer.setAnimationLoop(this.tick);
  }

  /**
   * 出海：小帆船先直直開出碼頭，再轉向外海、慢慢加速開走，鏡頭跟著往海上看；開遠了才 resolve，首頁再換到騎車頁
   * （騎車頁的開場是同一艘船從外海開進新的島）。減少動態效果時直接 resolve
   */
  depart(): Promise<void> {
    const boat = this.mobs.boat;
    if (!boat || !this.boatHome || this.opts.reducedMotion) return Promise.resolve();
    this.land();
    this.placeRing(null);
    this.flight = null;
    this.controls.enabled = false;
    const route = departRoute(this.boatHome);
    return new Promise((done) => {
      this.departure = { t: 0, route, done };
    });
  }

  /** 廣場骰子攤的牌子寫什麼，一行一句 */
  setStallSign(words: readonly string[]): void {
    this.stallSign = words;
    this.diceStall?.write(words);
    this.dirty = true;
  }

  /** 小螃蟹的牌子被點到時寫什麼（請投幣） */
  setCrabCoin(text: string): void {
    this.crabCoin = text;
    this.crabSign?.setCoin(text);
  }

  /** 噗溜被點到喊什麼 */
  setPuliu(words: PuliuWords): void {
    this.puliu = words;
  }

  /** 換天色：載好以後會演一段日落或日出，還沒載好（或減少動態效果）就直接換好 */
  setHour(hour: Hour): void {
    const instant = !this.data || this.opts.reducedMotion;
    this.sky.set(hour, instant);
    this.setNight(hour === 'night');
    if (instant) this.applyMood();
  }

  /** 島民的作息：天全黑才算晚上（傍晚、清晨還醒著），一按夜晚就開始往回走 */
  private setNight(night: boolean): void {
    this.night = night;
    this.slime?.setNight(night);
    this.gulls?.setNight(night);
    this.walker?.setNight(night, this.opts.reducedMotion);
    this.goblin?.setNight(night, this.opts.reducedMotion);
    this.tower?.setNight(night);
  }

  /** 左下角的卡片蓋住哪裡 */
  setCover(cover: Cover): void {
    this.cover = cover;
    this.aim();
  }

  /** 選了某棟：圈起來，鏡頭把它移到畫面正中間。null 是取消選取：收起圈圈，鏡頭留在原地 */
  setSelected(id: BuildingId | null): void {
    if (id === this.selected) return;
    this.selected = id;
    if (id) this.greeting = false;
    this.aim();
    this.land();
    if (!this.data) return; // 還沒載好：載好時會照 selected 放圈圈，鏡頭保持全景
    this.placeRing(id);
    if (!id) return;
    const b = this.data.buildings[id];
    // 看著建築的半腰（地面和標籤的中間），整棟才會在正中間；島很大，離太遠就順便拉近
    const to = new Vector3(b.x, (b.y + this.data.anchors[id][1]) / 2, b.z);
    const fromDist = this.camera.position.distanceTo(this.controls.target);
    const toDist = Math.min(fromDist, Math.max(FOCUS_MIN, b.r * FOCUS_BY_RING));
    if (this.opts.reducedMotion) {
      this.moveTarget(to.sub(this.controls.target));
      this.setDistance(toDist);
    } else {
      this.flight = { from: this.controls.target.clone(), to, t: 0, fromDist, toDist };
    }
    this.dirty = true;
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
    this.dirty = true;
  }

  private pixelRatio(): number {
    return Math.min(devicePixelRatio, MAX_PIXEL_RATIO) * this.quality.level.scale;
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    if (this.follow) return this.resizeAloft(w, h);
    const aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.viewAspect = aspect;
    // 橫向能看到整座島；直向寬度不夠，退後一些、允許左右裁切
    const fit = (FIT_HALF * this.reach) / (Math.tan((FOV * Math.PI) / 360) * aspect);
    const distance = Math.min(DISTANCE.max * this.reach, Math.max(DISTANCE.min * this.reach, fit));
    this.homeDistance = distance;
    this.aim();
    this.applyViewOffset();
    this.controls.minDistance = 20;
    this.controls.maxDistance = distance * 1.25;
    const offset = this.camera.position.clone().sub(this.controls.target).setLength(distance);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.dirty = true;
  }

  /** 跟著龍飛的時候轉了手機：先照新的大小飛，下車再重新算看島的距離 */
  private resizeAloft(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyViewOffset();
    this.dirty = true;
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.controls.dispose();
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
    this.timer.dispose();
    discardCanvas(this.renderer);
  }

  /**
   * 畫面往右、往上挪 shift 那麼多：直向畫面上面有標題和按鈕、下面有卡片，
   * 「正中間」是兩者之間那一塊的中間
   */
  private applyViewOffset(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const top = w < h ? (h * TOP_BAR) / 2 : 0;
    const { x, y } = this.follow ? NO_SHIFT : this.shift;
    if (x || y || top) this.camera.setViewOffset(w, h, -x, y - top, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  /** 重新算該讓開多少（卡片高度、選到的建築、畫面大小變了） */
  private aim(): void {
    this.shiftGoal.copy(this.selected || !this.greeting ? this.roomForPick() : this.roomForPier());
    this.dirty = true;
  }

  /** 選了建築：它在正中間，直向畫面往上讓開卡片 */
  private roomForPick(): Vector2 {
    const tall = this.canvas.clientWidth < this.canvas.clientHeight;
    return new Vector2(0, tall && this.selected ? this.cover.height / 2 : 0);
  }

  /** 剛上島看整座島：牽車的地方在左下角，被歡迎卡蓋住就讓出來 */
  private roomForPier(): Vector2 {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return new Vector2();
    const tall = w < h;
    const eye = new PerspectiveCamera(FOV, w / h);
    eye.position.copy(HOME_VIEW).setLength(this.homeDistance).add(this.home);
    eye.lookAt(this.home);
    eye.updateMatrixWorld();
    const at = RENTAL.at.clone().project(eye);
    const x = ((at.x + 1) / 2) * w;
    const y = ((1 - at.y) / 2) * h + (tall ? (h * TOP_BAR) / 2 : 0);
    const low = y + PIER_ROOM - (h - this.cover.height);
    if (low <= 0) return new Vector2();
    const most = w * PIER_SHIFT;
    if (tall) return new Vector2(MathUtils.clamp(PIER_ROOM / 2 - x, 0, most), Math.min(low, most));
    return new Vector2(MathUtils.clamp(this.cover.right + PIER_ROOM - x, 0, most), 0);
  }

  /** shift 追上 shiftGoal，有變就重新設 view offset；回傳有沒有變 */
  private easeShift(dt: number): boolean {
    const gap = this.shiftGoal.clone().sub(this.shift);
    if (gap.lengthSq() === 0) return false;
    // 第一個畫面直接擺好
    const jump = this.opts.reducedMotion || !this.frames || gap.length() < 0.5;
    if (jump) this.shift.copy(this.shiftGoal);
    else this.shift.addScaledVector(gap, Math.min(1, dt * 5));
    this.applyViewOffset();
    return true;
  }

  // ---------------------------------------------------------------- 每一格

  private readonly tick = (time: number): void => {
    if (this.quality.frame(time)) this.applyQuality();
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const animate = !this.opts.reducedMotion;

    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / 0.9);
      const k = f.t < 0.5 ? 2 * f.t ** 2 : 1 - (-2 * f.t + 2) ** 2 / 2; // easeInOutQuad
      this.moveTarget(f.from.clone().lerp(f.to, k).sub(this.controls.target));
      this.setDistance(f.fromDist + (f.toDist - f.fromDist) * k);
      if (f.t === 1) this.flight = null;
    }
    if (this.departure) this.sailAway(dt);
    if (this.easeShift(dt)) this.dirty = true;
    const moved = !this.follow && this.controls.update();

    if (this.sky.update(dt)) this.applyMood();
    const t = this.timer.getElapsed();
    if (animate) this.animate(t, dt);
    const audio = this.opts.audio ?? (() => null);
    if (this.tower?.update(dt, animate, this.camera, audio, DRAGON_NEAR)) this.dirty = true;
    if (this.follow) this.fly(dt);
    const { x, z } = this.follow?.target ?? this.controls.target;
    if (this.lamps?.follow(x, z)) this.dirty = true;
    this.grassland?.follow(x, z);
    if (this.kingHere?.update(dt, this.camera.position, animate)) this.dirty = true;
    if (this.emotes.update(dt, this.camera, animate)) this.dirty = true;
    if (this.crabSign?.update(dt, this.camera, this.night, false, animate)) this.dirty = true;
    this.mail?.update(dt, this.camera, animate);
    if (this.slime?.update(t, dt, animate)) this.dirty = true;
    if (this.gulls?.update(t, dt, animate)) this.dirty = true;
    if (!(animate || moved || this.dirty || this.lights.busy)) return;

    // 鏡頭在動（拖曳、飛過去、出海）照螢幕更新率畫；沒在動只有小動畫，畫慢一點就好
    const busy = moved || !!this.flight || !!this.departure || !!this.follow;
    if (!busy && time - this.lastFrame < 1000 / IDLE_FPS) return;
    this.lastFrame = time;
    // 陰影隔幾格才重畫；出海時船跑得快、減少動態效果時很少畫，都每格重畫
    const shadow =
      this.frames++ % (SHADOW_EVERY * this.quality.level.shadowGap) === 0 ||
      !!this.departure ||
      !animate;
    if (shadow) this.renderer.shadowMap.needsUpdate = true;
    this.lights.step();
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
    this.emitDragon();
    if (!this.follow) this.emitView();
  };

  // ---------------------------------------------------------------- 跟著龍飛

  /** 點了龍（或牠旁邊的「跟著龍飛」）：鏡頭飛過去跟著牠。現在不能跟就不動 */
  followDragon(): void {
    if (this.follow || this.departure || !this.tower?.canFollow) return;
    this.flight = null;
    this.before = poseOf(this.camera);
    this.controls.enabled = false;
    this.canvas.style.cursor = '';
    this.follow = new DragonFollow(
      this.camera,
      this.tower,
      this.camera.aspect < 1 ? FLY_FOV_TALL : FLY_FOV,
    );
    this.tower.follow(true);
    this.camera.far = this.sea?.widen(true) ?? FAR;
    this.camera.updateProjectionMatrix();
    this.opts.onAloft(true);
  }

  /** 我要下車：飛回起飛前看島的角度 */
  leaveDragon(): void {
    if (!this.follow || this.follow.leaving) return;
    this.tower?.follow(false);
    this.follow.leave(this.before!);
  }

  private fly(dt: number): void {
    this.dirty = true;
    if (this.tower?.asleep) this.leaveDragon(); // 天黑了，龍回窩睡覺
    const step = dt / SKY_FADE;
    const aloft = MathUtils.clamp(this.aloft + (this.follow!.leaving ? -step : step), 0, 1);
    if (aloft !== this.aloft) {
      this.aloft = aloft;
      this.paintDistance();
    }
    if (this.follow!.update(dt)) this.land();
  }

  /** 鏡頭馬上回到看島的角度（飛回來了，或要換頁、選建築） */
  private land(): void {
    if (!this.follow) return;
    if (!this.follow.leaving) this.tower?.follow(false);
    const { position, quaternion, fov } = this.before!;
    this.follow = null;
    this.aloft = 0;
    this.sea?.widen(false);
    this.camera.far = FAR;
    this.paintDistance();
    this.camera.position.copy(position);
    this.camera.quaternion.copy(quaternion);
    this.camera.fov = fov;
    this.controls.enabled = true;
    this.lastView = '';
    this.resizeIfNeeded();
    this.dirty = true;
    this.opts.onAloft(false);
  }

  /** 飛的時候轉過手機、改過視窗大小：看島的距離重新算 */
  private resizeIfNeeded(): void {
    this.camera.updateProjectionMatrix();
    if (Math.abs(this.camera.aspect - this.viewAspect) > 1e-3) this.resize();
  }

  private emitDragon(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const can = !this.follow && !this.departure && !!this.tower?.canFollow;
    this.opts.onDragon(can ? this.tower!.spot(this.camera, w, h) : null);
  }

  /** 出海的每一格：沿著航線越開越快，船頭對著前進方向；鏡頭跟著船走一半的距離，船就慢慢變小 */
  private sailAway(dt: number): void {
    const d = this.departure!;
    const boat = this.mobs.boat!;
    d.t += dt;
    const u = Math.min(1, (0.5 * DEPART_ACCEL * d.t * d.t) / d.route.getLength());
    const at = d.route.getPointAt(u);
    const heading = d.route.getTangentAt(u);
    const before = boat.position.clone();
    boat.position.x = at.x;
    boat.position.z = at.z;
    boat.rotation.y = Math.atan2(heading.x, heading.z); // 船頭是模型的 +z
    this.moveTarget(boat.position.clone().sub(before).setY(0).multiplyScalar(0.5));
    this.dirty = true;
    if (d.t >= DEPART_TIME) {
      this.departure = null;
      d.done();
    }
  }

  /** 小帆船放回碼頭邊（出海回來） */
  private dockBoat(): void {
    const boat = this.mobs.boat;
    if (!boat || !this.boatHome) return;
    this.departure = null;
    boat.position.x = this.boatHome.x;
    boat.position.z = this.boatHome.z;
    boat.rotation.y = this.boatHome.yaw;
    this.controls.enabled = true;
  }

  /**
   * 小樹精躲在大樹後面；石頭怪蹲在海邊的石頭旁邊、穿一樣的材質，
   * 鏡頭拉遠了才站起來走路，鏡頭一靠近就變回石頭。慢一點載好也沒關係
   */
  private addMonsters(root: Object3D, plants: Object3D, skin: IslandSkin | null): void {
    void Treant.load(root).then((treant) => {
      if (!treant || this.disposed) return;
      this.treant = treant;
      this.scene.add(treant.root);
    });
    const rocks = realRocks(plants);
    const footing = Footing.around(
      root,
      plants,
      rocks.map((r) => r.at),
    ).block(PIER_KEEP_OUT);
    void RockMonster.load(rocks, footing).then((rock) => {
      if (!rock || this.disposed) return;
      skin?.dressLikeRocks(rock.root);
      this.rock = rock;
      this.scene.add(rock.root);
    });
  }

  /** 碼頭的小舖、出租腳踏車、吊飾架和廣場的骰子攤：島先出來，這些晚一點到沒關係 */
  private async addPierDecor(): Promise<void> {
    try {
      const [{ loadPierDecor, PICK_BOX }, { DiceStall }] = await Promise.all([
        import('../../ride/three/pier-decor'),
        import('../../ride/three/dice-stall'),
      ]);
      if (this.fountain) this.diceStall = new DiceStall(this.fountain.floor, this.stallSign);
      const decor = await loadPierDecor(this.diceStall);
      for (const o of decor) await this.renderer.compileAsync(o, this.camera, this.scene);
      if (this.disposed) return;
      this.scene.add(...decor);
      for (const o of decor) o.traverse((box) => box.name === PICK_BOX && this.pickables.push(box));
      this.renderer.shadowMap.needsUpdate = true;
      this.dirty = true;
    } catch (err) {
      console.warn('碼頭的小舖沒來', err);
    }
  }

  /** 部屋的信箱：有沒拆的信就豎旗子；null 是信箱還沒開張 */
  setMail(mail: boolean | null): void {
    this.hasMail = mail;
    this.placeMail();
  }

  /** 島載好、信箱也開張了才搬 */
  private placeMail(): void {
    if (this.hasMail === null || !this.pickables.length) return;
    if (!this.mail) {
      this.mail = MailPost.install(this.scene);
      this.mail.setWord(this.mailWord);
      this.mail.root.userData['building'] = 'blog';
      this.pickables.push(this.mail.root);
      this.scene.add(this.mail.root);
    }
    this.mail.set(this.hasMail);
    this.renderer.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  /** 信箱上那塊「有信」，跟著語言換 */
  setMailWord(word: string): void {
    this.mailWord = word;
    this.mail?.setWord(word);
    this.dirty = true;
  }

  /** 街機小螃蟹是電玩館的店員；點牠會表演，要進電玩館點房子或名牌 */
  private addWalker(data: IslandData): void {
    void Walker.load(data.walker, this.night).then((walker) => {
      if (!walker || this.disposed) return;
      walker.setNight(this.night, true); // 載入途中換過日夜
      this.walker = walker;
      this.crabSign = new CrabSign(walker.root, this.crabCoin);
      this.scene.add(...walker.objects, this.crabSign.root);
      this.dirty = true;
    });
  }

  /** 哥布林要知道哪裡走得過去；別的島民的地盤先圍起來，剩下的遇到了再讓路 */
  private async addGoblin(data: IslandData): Promise<void> {
    if (!this.tower) return;
    const [x, , z] = data.scarecrow;
    const grid = await this.tower.survey(data.walker, [
      { x, z, r: 1 },
      ...PIER_KEEP_OUT,
      ...data.slimeWalk.map(([sx, sz]) => ({ x: sx, z: sz, r: 0.9 })),
    ]);
    const { pile } = this.tower;
    const others = () => [this.slime, this.kingHere].flatMap((m) => (m ? [m.root.position] : []));
    const height = (hx: number, hz: number) => grid.heightAt(hx, hz);
    const sacks = new BoneSacks(TUNNEL.sacks, height);
    const world = { grid, pile, tunnel: TUNNEL, sacks, others };
    const goblin = await Goblin.load(world, () => this.night);
    if (!goblin || this.disposed) return;
    this.goblin = goblin;
    this.scene.add(goblin.root, sacks.root, ...buildBurrows(height));
    this.renderer.shadowMap.needsUpdate = true;
  }

  private animate(t: number, dt: number): void {
    this.sea?.update(t);
    this.treant?.update(dt);
    this.walker?.update(dt);
    this.goblin?.update(dt);
    this.fish?.update(dt);
    this.fountain?.update(t, true);
    this.rock?.update(dt, this.camera.position);
    this.clouds?.update(t);
    this.wind.update(t);
    this.breeze.update(t);
    this.look.neon.update(t);
    this.look.update(t);
    const { dice, boat } = this.mobs;
    if (dice && this.data) {
      dice.rotation.y += dt * 0.7;
      dice.rotation.x = Math.sin(t * 0.6) * 0.3;
      dice.position.y = this.diceY + Math.sin(t * 1.4) * 0.25 * this.scale;
    }
    if (boat) {
      boat.position.y = this.boatY + Math.sin(t * 1.3) * 0.08;
      boat.rotation.z = Math.sin(t * 0.9) * 0.04;
    }
    if (this.ring) {
      const s = 1 + Math.sin(t * 3) * 0.04;
      this.ring.scale.set(s, 1, s);
    }
  }

  // ---------------------------------------------------------------- 建立

  private buildRing(): void {
    this.ring = new Mesh(
      new RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: '#7b4dff',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.ring.renderOrder = 2;
    this.scene.add(this.ring);
  }

  private placeRing(id: BuildingId | null): void {
    if (!this.ring) return;
    this.dirty = true;
    const b = id && this.data?.buildings[id];
    this.ring.visible = !!b;
    if (!b) return;
    this.ring.position.set(b.x, b.y + 0.14, b.z);
    this.ring.geometry.dispose();
    this.ring.geometry = new RingGeometry(b.r - 0.28, b.r, 48).rotateX(-Math.PI / 2);
  }

  /** 照現在的天色調燈光、海、雲、霧。換天色的那十幾秒每一格都會叫，不能在這裡換掉材質或霧 */
  private applyMood(): void {
    const m = this.sky.now;
    const lit = litOf(m);
    this.look.apply(m, this.hemi, this.sun, SUN_FAR * this.reach);
    this.lights.set(needsLamps(m), !this.drawing);
    this.lamps?.setIntensity(LAMP, lit);
    this.fountain?.setLit(lit);
    this.clouds?.paint(m);
    if (this.sea) {
      const tone = this.sea.paint(m);
      this.scene.background = tone.far;
      this.scene.fog ??= new Fog(0, 90 * this.reach, 200 * this.reach);
      this.heaven.paint(m, tone);
      this.paintDistance();
    }
    this.dirty = true;
  }

  /**
   * 遠方：看整座島時四周都是深海；跟著龍飛會看到海平線，換成騎車頁那片天空和霧。
   * aloft 是換了幾成，霧和遠海慢慢換；天空在海平線上面，看島的角度看不到，直接出現就好
   */
  private paintDistance(): void {
    const fog = this.scene.fog as Fog;
    const w = this.aloft;
    const { heaven, reach } = this;
    heaven.mesh.visible = w > 0;
    fog.color.copy(this.scene.background as Color).lerp(heaven.fog, w);
    fog.near = MathUtils.lerp(90 * reach, SKY_FOG.near, w);
    fog.far = MathUtils.lerp(200 * reach, SKY_FOG.far, w);
    this.sea?.setDistance(MathUtils.lerp(1, heaven.haze, w), heaven.glow, heaven.sheen * w);
  }

  // ---------------------------------------------------------------- 鏡頭

  private moveTarget(delta: Vector3): void {
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  /** 鏡頭離看的點多遠（方向不變） */
  private setDistance(d: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target).setLength(d);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  /**
   * 照島的大小擺鏡頭、陰影：reach 是海岸最遠的 x 跟原本那座小島比、scale 是建築放大幾倍。
   * 鏡頭看的中心在島的中心再往前一點
   */
  private fitIsland(data: IslandData): void {
    const xs = data.outline.map(([x]) => Math.abs(x));
    const zs = data.outline.map(([, z]) => z);
    this.reach = Math.max(...xs) / BASE_REACH;
    this.scale = data.scale ?? 1;
    this.home.set(
      0,
      HOME_Y * this.scale,
      (Math.min(...zs) + Math.max(...zs)) / 2 + HOME_AHEAD * this.reach,
    );
    const reachable = Object.values(data.buildings).map(
      (b) => Math.hypot(b.x - this.home.x, b.z - this.home.z) + PAN_MARGIN,
    );
    this.panLimit = Math.max(PAN_LIMIT * this.reach, ...reachable);
    if (!this.flight && !this.selected) {
      const offset = this.camera.position.clone().sub(this.controls.target);
      this.controls.target.copy(this.home);
      this.camera.position.copy(this.home).add(offset.multiplyScalar(this.reach));
    }
    const r = this.reach;
    this.sun.position.copy(SUN).multiplyScalar(SUN_FAR * r);
    Object.assign(this.sun.shadow.camera, {
      left: -22 * r,
      right: 22 * r,
      top: 22 * r,
      bottom: -22 * r,
      near: 5 * r,
      far: 80 * r,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  /** 拖曳平移不要跑出島外太遠 */
  private clampTarget(): void {
    const t = this.controls.target;
    const dx = t.x - this.home.x;
    const dz = t.z - this.home.z;
    const len = Math.hypot(dx, dz);
    const limit = this.panLimit;
    if (len > limit) {
      const k = limit / len - 1;
      this.moveTarget(new Vector3(dx * k, 0, dz * k));
    }
  }

  /** 鏡頭動了才重新投影標籤位置，避免每一格都叫 Angular 更新 */
  private emitView(): void {
    if (!this.data) return;
    const p = this.camera.position;
    const key = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)},${this.canvas.clientWidth}x${this.canvas.clientHeight},${this.shift.x.toFixed()},${this.shift.y.toFixed()}`;
    if (key === this.lastView) return;
    this.lastView = key;

    const anchors = {} as Anchors;
    const v = new Vector3();
    for (const [id, [x, y, z]] of Object.entries(this.data.anchors) as [BuildingId, number[]][]) {
      v.set(x, y, z).project(this.camera);
      anchors[id] = { x: ((v.x + 1) / 2) * 100, y: ((1 - v.y) / 2) * 100 };
    }
    this.opts.onAnchors(anchors);
    const t = this.controls.target;
    this.opts.onView({ x: t.x, z: t.z, heading: Math.atan2(t.x - p.x, t.z - p.z) });
  }

  // ---------------------------------------------------------------- 點選

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.fingers.add(e.pointerId);
    this.press =
      this.fingers.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 } : null;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.trace(e);
    const press = this.press;
    this.onPointerCancel(e);
    if (press?.id !== e.pointerId || press.moved > TAP_SLOP || this.follow) return; // 在轉島，不是點
    const monster = this.monsterAt(e);
    if (monster) return monster.poke();
    this.opts.onPick(this.hit(e)?.id ?? null);
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    this.press = null;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    this.trace(e);
    if (e.buttons || e.pointerType !== 'mouse' || this.follow) return;
    this.canvas.style.cursor = this.monsterAt(e) || this.hit(e) ? 'pointer' : '';
  };

  /** 記下手指離按下的地方最遠到過多遠（拖出去又拖回來也算拖）；跟著龍飛時拖曳是繞著龍看 */
  private trace(e: PointerEvent): void {
    const p = this.press;
    if (p?.id !== e.pointerId) return;
    p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x, e.clientY - p.y));
    if (!this.follow) return;
    this.follow.drag(e.clientX - p.x, e.clientY - p.y);
    [p.x, p.y] = [e.clientX, e.clientY];
  }

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.follow) return;
    e.preventDefault();
    this.follow.zoom(-Math.sign(e.deltaY));
  };

  /** 點得到的怪物 */
  private pokables(): Pokable[] {
    const { slime, rock, treant, walker, goblin, tower } = this;
    const t = this.timer.getElapsed();
    const list: Pokable[] = [];
    if (slime)
      list.push({
        root: slime.root,
        height: 1.4,
        poke: () => {
          slime.poke(t);
          const { asleep } = slime;
          const words = asleep ? this.puliu.asleep : this.puliu.awake;
          this.emotes.say(words, slime.root, asleep ? 1.2 : 1.35, asleep);
          this.opts.onPuliu(asleep);
          if (!asleep) this.annoy(this.pokes.add(t));
        },
      });
    if (rock)
      list.push({
        root: rock.root,
        height: 2,
        poke: () => this.emotes.show(rock.poke() ? 'sweat' : 'dots', rock.root, 1.8),
      });
    if (treant)
      list.push({
        root: treant.root,
        height: 2.2,
        poke: () => {
          if (!this.opts.reducedMotion) treant.poke(this.camera.position);
          this.emotes.show('gasp', treant.root, 2.2);
        },
      });
    if (walker)
      list.push({
        root: walker.root,
        height: 3.4, // 連頭上的牌子
        poke: () => {
          this.crabSign?.insertCoin();
          if (!walker.poke()) this.emotes.show('snore', walker.root, 4.2);
        },
      });
    if (goblin && !goblin.hidden)
      list.push({
        root: goblin.root,
        height: 1.5,
        poke: () => {
          if (goblin.asleep) this.emotes.show('snore', goblin.root, 1);
          else this.emotes.show('gasp', goblin.root, 1.7);
          if (!this.opts.reducedMotion) goblin.poke(this.camera.position);
        },
      });
    if (tower?.dragon)
      list.push({
        root: tower.dragon,
        height: tower.pose.height,
        poke: () => {
          if (tower.canFollow) this.followDragon();
          else if (tower.asleep) tower.snore();
          else if (this.night) this.emotes.show('dots', tower.dragon!, tower.pose.height);
          else this.emotes.show('gasp', tower.dragon!, tower.pose.height);
        },
      });
    return list;
  }

  /** 滑鼠（手指）底下的怪物。全景裡牠們很小，差幾 px 也算；被山或房子擋住的不算 */
  private monsterAt(e: PointerEvent): Pokable | null {
    const floor = this.tower?.floor;
    const { left, top, width: w, height: h } = this.canvas.getBoundingClientRect();
    const reach = e.pointerType === 'mouse' ? REACH_MOUSE : REACH_TOUCH;
    const eye = this.camera.position;
    const px = h / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    const at = new Vector3();
    let best: { m: Pokable; k: number; dist: number; direct: boolean } | null = null;
    for (const m of this.pokables()) {
      m.root.getWorldPosition(at);
      at.y += m.height / 2;
      const dist = eye.distanceTo(at);
      const r = (m.height * 0.6 * px) / dist;
      const p = at.clone().project(this.camera);
      if (p.z > 1) continue;
      const d = Math.hypot(
        ((p.x + 1) / 2) * w + left - e.clientX,
        ((1 - p.y) / 2) * h + top - e.clientY,
      );
      const k = d / Math.max(r, reach);
      if (k > 1 || (best && k > best.k)) continue;
      if (floor?.hides(eye, at, m.height)) continue;
      best = { m, k, dist, direct: d <= r };
    }
    if (!best) return null;
    // 點在建築上：怪物真的站在它前面才算點到怪物
    const house = this.hit(e);
    return house && (!best.direct || house.distance < best.dist - best.m.height) ? null : best.m;
  }

  /** 史萊姆被連戳：第二下先把大噗溜王叫起來準備，第五下牠就來了 */
  private annoy(times: number): void {
    if (times < 2 || !this.slime || this.kingHere?.here) return;
    this.king ??= KingVisit.load(this.slime, this.emotes).then(async (king) => {
      if (!king || this.disposed) return null;
      king.root.visible = true; // 藏著的不會編著色器
      await this.renderer.compileAsync(king.root, this.camera, this.scene).catch(() => null);
      king.root.visible = false;
      this.scene.add(king.root);
      return (this.kingHere = king);
    });
    if (times < ANGER) return;
    this.pokes.reset();
    void this.king.then((king) => !this.night && king?.come());
  }

  /** 滑鼠底下是哪棟建築、離鏡頭多遠 */
  private hit(e: PointerEvent): { id: BuildingId; distance: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const [first] = this.raycaster.intersectObjects(this.pickables, true);
    const id = first && this.buildingOf(first.object);
    return id ? { id, distance: first.distance } : null;
  }

  private buildingOf(obj: Object3D | null): BuildingId | null {
    for (let o = obj; o; o = o.parent) {
      if (o.userData['building']) return o.userData['building'] as BuildingId;
    }
    return null;
  }
}

/** 出海的航線（水平面上，y 一律 0）：照船頭方向直直開出碼頭，再彎向「島中心 → 船」的外海方向 */
function departRoute(home: { x: number; z: number; yaw: number }): CurvePath<Vector3> {
  const start = new Vector3(home.x, 0, home.z);
  const ahead = new Vector3(Math.sin(home.yaw), 0, Math.cos(home.yaw));
  const sea = start.clone().normalize();
  const clear = start.clone().addScaledVector(ahead, DEPART_CLEAR);
  const bend = clear.clone().addScaledVector(ahead, DEPART_BEND);
  const route = new CurvePath<Vector3>();
  route.add(new LineCurve3(start, clear));
  route.add(new QuadraticBezierCurve3(clear, bend, bend.clone().addScaledVector(sea, DEPART_FAR)));
  return route;
}
