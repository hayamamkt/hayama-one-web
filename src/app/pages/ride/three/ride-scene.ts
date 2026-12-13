import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Fog,
  HemisphereLight,
  type Material,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Shape,
  SRGBColorSpace,
  Timer,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LampPool } from '../../../shared/three/lamp-pool';
import { LIGHT, Look } from '../../../shared/three/look';
import { PHOTO_H, PHOTO_W } from '../postcard';
import type { Outfit } from '../../../core/site/outfit';
import { Sea } from '../../../shared/three/sea';
import type { RideMode } from '../../../core/site/ride';
import { Bike } from './bike';
import {
  type Edge,
  type Exit,
  type Place,
  type RideData,
  RoadNet,
  type RoadName,
  type SpotData,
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
 * - riding   沿路騎：按住踩踏板，上坡變慢、下坡變快；到了岔路選左或右
 * - photo    停在打卡點拍照：鏡頭轉到明信片的角度，看清楚景色再按快門（或不拍了）
 * - docked   騎回碼頭停好，等騎的人決定回家、繼續找星星，還是再騎一圈
 *
 * 兩種玩法（setMode）：還沒選之前腳踏車停在碼頭不會動。
 * - tour       逛島：按住踩踏板，騎到打卡點停下來拍照；路上沒有星星、不計時
 * - challenge  挑戰：踩踏板要左右腳輪流（stroke），節奏越穩越快、同一隻腳連踩會打滑；不停下來拍照
 *
 * 星星挑戰：路上擺了一顆顆星星（starPlaces），騎過去就吃掉。從腳踏車開始動算起，吃完最後一顆為止；
 * 要繞哪幾條路、按什麼順序，就是騎的人自己的盤算。星星還沒吃完就回到碼頭，計時先停，
 * 可以掉頭繼續找（星星還在）或重新開始。用場景自己的時間（每格最多算 0.1 秒），
 * 裝置卡卡的時候車子走得慢、時間也算得少，對誰都公平。
 *
 * 打卡點：還沒拍過的，騎近了會自己慢下來、剛好停在點上，進入 photo；拍過的不會硬停，
 * 快到時告訴畫面（onSpotAhead），騎的人按「再拍一張」才停。按快門那一格改從明信片鏡頭畫，
 * 畫完馬上把畫面裁成明信片的照片交出去（onSnap）。拍照時不計時。
 *
 * 換裝（setShowcase）：車子煞停，鏡頭繞到騎士的斜前方，讓人看得到自己換了什麼；計時暫停。
 */

/** 換裝時騎士在畫面的哪裡：side 是面板在左邊（騎士偏右），bottom 是面板在下面（騎士偏上） */
export type Showcase = 'side' | 'bottom';

export type RidePhase = 'sailing' | 'landing' | 'riding' | 'photo' | 'docked';

/** 挑戰模式踩的是哪隻腳 */
export type Foot = 'L' | 'R';

/** 挑戰模式的節奏：下一腳該踩哪隻、連續踩穩了幾下、剛剛是不是同一隻腳連踩打滑 */
export interface Rhythm {
  next: Foot | null;
  combo: number;
  slip: boolean;
}

/** 前面有岔路：可以選的路由左排到右，selected 是目前選的那條；stars 是那條路上還沒吃的星星 */
export interface Fork {
  options: { name: RoadName; turn: number; stars: number }[];
  selected: number;
}

export interface RideSceneOptions {
  /** 哪座島（路網在 /models/ride/<island>.json） */
  island: string;
  /** 模型放在哪（不含副檔名：<model>.glb、<model>.plants.glb） */
  model: string;
  /** 開場搭小帆船從外海開進來（本島不用，直接從碼頭出發） */
  sail: boolean;
  reducedMotion: boolean;
  onProgress?: (ratio: number) => void;
  onPhase: (phase: RidePhase) => void;
  /** 前面有岔路時送出選項；過了路口送出 null */
  onFork: (fork: Fork | null) => void;
  /** 時速（整數，給畫面上的碼表） */
  onSpeed: (kmh: number) => void;
  /** 星星挑戰騎了幾秒（每 0.1 秒送一次）；done 是全部吃完了，這就是成績 */
  onLap?: (seconds: number, done: boolean) => void;
  /** 吃了幾顆星星、一共幾顆 */
  onStars?: (got: number, total: number) => void;
  /** 停在打卡點、鏡頭對著哪一個（null 是拍完或不拍了） */
  onPhoto?: (spot: string | null) => void;
  /** 前面不遠有拍過的打卡點，可以再停下來拍一張（null 是沒有） */
  onSpotAhead?: (spot: string | null) => void;
  /** 按了快門拍到的照片（PHOTO_W × PHOTO_H） */
  onSnap?: (spot: string, photo: HTMLCanvasElement) => void;
  /** 挑戰模式每踩一腳（或打滑）送出節奏 */
  onRhythm?: (rhythm: Rhythm) => void;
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

// ---------------------------------------------------------------- 鏡頭

const FOV = 50;
/** 斜後方跟拍：在車後多遠、多高、往右偏多少 */
const CAM_BACK = 6.4;
const CAM_UP = 2.9;
const CAM_RIGHT = 1.6;
const VOYAGE_TIME = 7.5;
/** 船從多遠的海上開過來 */
const VOYAGE_FROM = 58;
const HOP_TIME = 0.9;
/** 明信片鏡頭的上下視角；離開打卡點多遠之後，再經過會再停一次 */
const POSTCARD_FOV = 42;
const SPOT_REARM = 20;
/** 停到打卡點的減速度；拍過的打卡點在前面多遠以內，畫面上出現「再拍一張」 */
const SPOT_BRAKE = 3;
const SPOT_AHEAD = 30;
/** 星星：浮在路面上多高、騎到多近就吃掉、吃掉時彈一下的時間 */
const STAR_UP = 1.25;
const STAR_HIT = 1.6;
const STAR_POP = 0.35;
/**
 * 挑戰模式的踩踏板：每踩一腳往前推一下（越快推得越少），最高速看節奏穩不穩。
 * 比 STROKE_MIN 還快的連打不算（腳滑掉了），隔超過 STROKE_LOST 秒節奏就斷了；
 * 跟上一腳的間隔差不到 STEADY 就算踩穩了，連續踩穩 COMBO_FULL 下最高速多 COMBO_BONUS
 */
const STROKE_DV = 1;
const V_RHYTHM = 8.5;
const STROKE_MIN = 0.08;
const STROKE_LOST = 1.1;
const STEADY = 0.3;
const COMBO_FULL = 10;
const COMBO_BONUS = 0.25;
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
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.3, 900);
  private readonly timer = new Timer();
  private readonly hemi = new HemisphereLight();
  private readonly sun = new DirectionalLight();
  private readonly look = new Look();
  private lamps: LampPool | null = null;
  private sea: Sea | null = null;
  private deep = new Color('#2f97c2');

  private net: RoadNet | null = null;
  private bike: Bike | null = null;
  private boat: Object3D | null = null;
  private boatHome = new Vector3();
  /** 名字是 spin_<軸>_… 的物件：繞自己原點的那個軸一直轉 */
  private spinners: { obj: Object3D; axis: 'x' | 'y' | 'z' }[] = [];
  /** 打卡點（見 Spot） */
  private spots: Spot[] = [];
  /** 拍過的打卡點（不會硬停） */
  private taken = new Set<string>();
  /** 正在取景的打卡點（photo）、這一格要按快門的打卡點 */
  private framing: Spot | null = null;
  private snapping: SpotData | null = null;
  private lastAhead: string | null = null;
  /** 一般騎車時的上下視角（直向畫面比較寬），拍照時鏡頭慢慢縮放到明信片的視角 */
  private baseFov = FOV;
  private readonly postcardCam = new PerspectiveCamera(POSTCARD_FOV, 1, 0.3, 900);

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
  private night = false;
  private disposed = false;
  private outfit: Outfit | null = null;
  private showcase: Showcase | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: RideSceneOptions,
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

    // 陽光的陰影只照腳踏車附近一塊，跟著車走（整座島太大，一張陰影貼圖會糊掉）
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    Object.assign(this.sun.shadow.camera, {
      left: -24,
      right: 24,
      top: 24,
      bottom: -24,
      near: 5,
      far: 90,
    });
    this.scene.add(this.hemi, this.sun, this.sun.target);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('blur', this.onBlur);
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
    const [gltf, plants, data, bike] = await Promise.all([
      loader.loadAsync(`${url}.glb`, progress(0)),
      loader.loadAsync(`${url}.plants.glb`, progress(1)),
      fetch(`/models/ride/${this.opts.island}.json`).then((r) => {
        if (!r.ok) throw new Error(`${this.opts.island}.json ${r.status}`);
        return r.json() as Promise<RideData>;
      }),
      Bike.load(this.look),
    ]);
    if (this.disposed) return;

    const root = gltf.scene;
    this.look.adopt(root, (mesh) => mesh.name !== 'terrain' && mesh.name !== 'lake');
    this.look.adopt(plants.scene);
    this.scene.add(root, plants.scene);
    this.net = new RoadNet(data);
    this.spots = (data.spots ?? []).map((spot) => {
      const { edge, s } = this.net!.locate(spot.at[0], spot.at[2]);
      return { data: spot, edge, s, armed: true, want: false };
    });
    this.bike = bike;
    if (this.outfit) bike.setOutfit(this.outfit);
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
    this.scene.add(...this.lamps.objects);
    // 會動的海面蓋住整座島再多一圈（約 1 一格）
    const reach = Math.max(...data.outline.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z))));
    const size = Math.max(170, Math.ceil(2 * (reach + 20)));
    this.sea = new Sea(data.outline, size, size);
    this.scene.add(this.sea.surface, this.sea.floor);

    this.place = this.net.start();
    if (this.opts.reducedMotion || !this.opts.sail || !this.boat) this.startRiding();
    else this.startSailing();

    this.applyMood();
    this.resize();
    this.timer.connect(document);
    this.renderer.setAnimationLoop(this.tick);
  }

  setNight(night: boolean): void {
    this.night = night;
    this.applyMood();
  }

  setOutfit(outfit: Outfit): void {
    this.outfit = outfit;
    this.bike?.setOutfit(outfit);
  }

  /** 換裝面板打開（null 是關上） */
  setShowcase(mode: Showcase | null): void {
    this.showcase = mode;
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
    if (mode !== 'tour' && this.phase === 'photo') this.endPhoto();
  }

  /**
   * 挑戰模式踩一腳。左右輪流才推得動，節奏越穩最高速越高；同一隻腳連踩會打滑
   */
  stroke(foot: Foot): void {
    if (this.mode !== 'challenge' || this.phase !== 'riding' || this.showcase) return;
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

  /** 拍過的打卡點（手帳裡已經有明信片的） */
  setTaken(spots: readonly string[]): void {
    this.taken = new Set(spots);
  }

  /** 「再拍一張」：前面那個拍過的打卡點也停下來 */
  wantPhoto(id: string): void {
    const spot = this.spots.find((s) => s.data.id === id);
    if (spot) spot.want = true;
  }

  /** 按快門：下一格從明信片鏡頭拍下來 */
  shutter(): void {
    if (this.phase === 'photo' && this.framing) this.snapping = this.framing.data;
  }

  /** 不拍了：繼續騎 */
  skipPhoto(): void {
    if (this.phase === 'photo') this.endPhoto();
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

  /**
   * 停在碼頭之後掉頭再騎。星星還沒吃完時，fresh 是重新開始（星星全部擺回去、計時歸零），
   * 不然就是繼續找；已經吃完了一定是新的一趟
   */
  rideAgain(fresh = true): void {
    if (this.phase !== 'docked' || !this.place) return;
    if (fresh || this.done) this.resetRun();
    this.place = { ...this.place, dir: this.place.dir > 0 ? -1 : 1 };
    this.yaw = this.net!.heading(this.place);
    this.setPhase('riding');
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 直向畫面左右比較窄：視角放寬一點，才看得到路
    this.baseFov = w < h ? FOV + 12 : FOV;
    this.camera.fov = this.framing ? this.framedFov(this.framing.data) : this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('blur', this.onBlur);
    const materials = new Set<Material>();
    this.scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.geometry.dispose();
      (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) =>
        materials.add(m),
      );
    });
    materials.forEach((m) => m.dispose());
    this.timer.dispose();
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------- 流程

  private setPhase(phase: RidePhase): void {
    // 船靠岸、跳下碼頭才是新的一趟；拍完照、從碼頭繼續找星星都還是同一趟（重新開始由 rideAgain 決定）
    if (phase === 'riding' && (this.phase === 'sailing' || this.phase === 'landing'))
      this.resetRun();
    this.phase = phase;
    this.phaseTime = 0;
    this.opts.onPhase(phase);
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

  // ---------------------------------------------------------------- 每一格

  private readonly tick = (time: number): void => {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const t = this.timer.getElapsed();
    this.phaseTime += dt;
    const animate = !this.opts.reducedMotion;

    if (this.phase === 'sailing') this.sail();
    else if (this.phase === 'landing') this.land();
    else if (this.phase === 'riding') this.ride(dt);
    this.standStill(dt);

    if (animate) {
      this.sea?.update(t);
      this.look.neon.update(t);
      for (const s of this.spinners) s.obj.rotation[s.axis] = t * SPIN;
    }
    this.bobBoat(t, animate);
    this.animateStars(t, dt, animate);
    this.followCamera(dt);
    this.lamps?.follow(this.camera.position.x, this.camera.position.z);
    if (this.snapping) this.snap(this.snapping);
    else this.renderer.render(this.scene, this.camera);
  };

  private sail(): void {
    const k = Math.min(1, this.phaseTime / VOYAGE_TIME);
    this.placeBoat(k);
    // 一開始霧很濃，開近了才散開，看到整座山
    const fog = this.scene.fog as Fog;
    const clear = MathUtils.smoothstep(k, 0.05, 0.75);
    fog.near = MathUtils.lerp(4, FOG_NEAR, clear);
    fog.far = MathUtils.lerp(30, FOG_FAR, clear);
    fog.color.copy(MIST).lerp(this.deep, clear);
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

    // 上下坡、踩踏板、阻力、煞車（挑戰模式的踩踏板在 stroke 裡一腳一腳推）
    const pedal = this.isPedaling();
    let a = -DRAG * this.speed - GRAVITY * net.slope(place);
    if (pedal && this.mode === 'tour' && !this.showcase)
      a += PUSH * Math.max(0, 1 - this.speed / V_PEDAL);
    if (this.braking || this.showcase) a -= BRAKE;
    this.speed = MathUtils.clamp(this.speed + a * dt, 0, V_MAX);

    // 前面是死路（碼頭）：自動減速，剛好停在末端
    const ahead = net.nodeAhead(place);
    const remaining = net.remaining(place);
    const deadEnd = net.exits(ahead, place).length === 0;
    if (deadEnd) this.speed = Math.min(this.speed, Math.sqrt(2 * DOCK_BRAKE * remaining) + 0.05);
    // 前面有要停的打卡點：慢慢煞車，剛好停在點上
    const stop = this.spotAhead();
    const stopping = stop && (stop.spot.want || !this.taken.has(stop.spot.data.id)) ? stop : null;
    if (stopping) {
      const cap = Math.sqrt(2 * SPOT_BRAKE * Math.max(0, stopping.r)) + 0.05;
      this.speed = Math.min(this.speed, cap);
    }

    const ds = this.speed * dt;
    this.advance(ds);
    bike.roll(ds, pedal && (this.mode === 'challenge' || this.speed < V_PEDAL));
    this.placeBike(dt);
    this.watchFork();
    this.watchSpots();
    if (stopping && this.distanceTo(stopping.spot) <= 0.05) return this.startPhoto(stopping.spot);

    const kmh = Math.round(this.speed * KMH);
    if (kmh !== this.lastKmh) {
      this.lastKmh = kmh;
      this.opts.onSpeed(kmh);
    }
    if (this.mode === 'challenge') {
      if (!this.showcase) this.tickLap(dt);
      this.eatStars();
    }
    if (deadEnd && net.remaining(this.place!) < 0.02) {
      this.speed = 0;
      this.opts.onSpeed((this.lastKmh = 0));
      this.setPhase('docked');
    }
  }

  /** 新的一趟：星星全部擺回去，計時歸零 */
  private resetRun(): void {
    this.lap = null;
    this.lastTenths = -1;
    this.done = false;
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
      // 岔路的路牌上有星星數，吃了一顆要跟著更新
      this.emitFork();
    }
  }

  /** 沿路往前 ds；過了路口就照選好的（沒選就走最直的）接到下一段路 */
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
      const pick =
        this.fork?.node === node ? this.fork.exits[this.fork.selected] : net.straightest(exits);
      p = net.enter(pick, 0);
      left -= room;
    }
    this.place = p;
  }

  /** 快到岔路時告訴畫面有哪些路可以選；過了路口就收起來 */
  private watchFork(): void {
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
        stars:
          this.mode === 'challenge'
            ? this.stars.filter((st) => !st.got && st.place.edge === e.edge).length
            : 0,
      })),
      selected: this.fork.selected,
    });
  }

  /** 前面（同一段路上、SPOT_AHEAD 以內）最近的打卡點，和還有多遠 */
  private spotAhead(): { spot: Spot; r: number } | null {
    if (this.mode !== 'tour') return null; // 挑戰時不停下來拍照
    let best: { spot: Spot; r: number } | null = null;
    for (const spot of this.spots) {
      if (!spot.armed) continue;
      const r = this.distanceTo(spot);
      if (r > -0.05 && r < SPOT_AHEAD && (!best || r < best.r)) best = { spot, r };
    }
    return best;
  }

  /** 往前騎還要多遠才到這個打卡點；不在這段路上就是 -Infinity */
  private distanceTo(spot: Spot): number {
    const p = this.place!;
    return spot.edge === p.edge ? (spot.s - p.s) * p.dir : -Infinity;
  }

  /** 離開打卡點夠遠了，下次經過可以再停；拍過的打卡點快到了，告訴畫面可以再拍一張 */
  private watchSpots(): void {
    const b = this.bike!.root.position;
    for (const spot of this.spots) {
      const [x, , z] = spot.data.at;
      if (!spot.armed && Math.hypot(b.x - x, b.z - z) > SPOT_REARM) spot.armed = true;
    }
    const ahead = this.spotAhead()?.spot;
    const id = ahead && this.taken.has(ahead.data.id) && !ahead.want ? ahead.data.id : null;
    if (id !== this.lastAhead) {
      this.lastAhead = id;
      this.opts.onSpotAhead?.(id);
    }
  }

  /** 停在打卡點：腳踏車擺正在點上，鏡頭慢慢轉到明信片的角度 */
  private startPhoto(spot: Spot): void {
    this.place = { ...this.place!, s: spot.s };
    this.speed = 0;
    this.placeBike(0);
    this.opts.onSpeed((this.lastKmh = 0));
    if (this.lastAhead) this.opts.onSpotAhead?.((this.lastAhead = null));
    this.framing = spot;
    this.setPhase('photo');
    this.opts.onPhoto?.(spot.data.id);
  }

  /** 拍完（或不拍了）：這個打卡點要離開夠遠才會再停，鏡頭回到車後面 */
  private endPhoto(): void {
    const spot = this.framing;
    if (spot) {
      spot.armed = false;
      spot.want = false;
    }
    this.framing = null;
    this.opts.onPhoto?.(null);
    this.setPhase('riding');
  }

  /** 主鏡頭要多大的上下視角，畫面裁成明信片的比例後，剛好是打卡點的視角 */
  private framedFov(spot: SpotData): number {
    const { width: w, height: h } = this.renderer.domElement;
    const cropH = (Math.min(w, (h * PHOTO_W) / PHOTO_H) * PHOTO_H) / PHOTO_W;
    const half = Math.tan(MathUtils.degToRad((spot.fov ?? POSTCARD_FOV) / 2)) * (h / cropH);
    return MathUtils.radToDeg(2 * Math.atan(half));
  }

  /**
   * 從打卡點的鏡頭畫一格，馬上裁成明信片的照片（同一格裡讀 canvas，不用 preserveDrawingBuffer）。
   * 畫面比明信片寬就裁左右；比較窄（手機直向）就裁上下，視角放大到裁完剛好是打卡點的視角
   */
  private snap(spot: SpotData): void {
    this.snapping = null;
    const gl = this.renderer.domElement;
    const { width: w, height: h } = gl;
    const cropW = Math.min(w, (h * PHOTO_W) / PHOTO_H);
    const cropH = (cropW * PHOTO_H) / PHOTO_W;
    const cam = this.postcardCam;
    cam.aspect = w / h;
    cam.fov = this.framedFov(spot);
    cam.updateProjectionMatrix();
    cam.position.set(...spot.cam);
    cam.lookAt(...spot.look);
    this.renderer.render(this.scene, cam);
    const photo = document.createElement('canvas');
    photo.width = PHOTO_W;
    photo.height = PHOTO_H;
    photo
      .getContext('2d')!
      .drawImage(gl, (w - cropW) / 2, (h - cropH) / 2, cropW, cropH, 0, 0, PHOTO_W, PHOTO_H);
    this.opts.onSnap?.(spot.id, photo);
    if (this.phase === 'photo') this.endPhoto();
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
    bike.root.position.set(x, y + ROAD_LIFT, z);
    bike.root.rotation.set(-Math.atan(net.slope(place)), this.yaw, this.lean, 'YXZ');
  }

  /** 停下來（在船上、停在碼頭、騎到一半停住）時一隻腳踩地撐著；一踩踏板就收腳 */
  private standStill(dt: number): void {
    const pedal = this.isPedaling();
    const still =
      this.phase === 'sailing' ||
      (this.phase === 'riding' && !!this.showcase && this.speed < 0.3) ||
      this.phase === 'docked' ||
      this.phase === 'photo' ||
      (this.phase === 'riding' && this.speed < 0.3 && !pedal);
    const k = still ? 1 : 0;
    this.stand += (k - this.stand) * (1 - Math.exp(-dt * (still ? 5 : 9)));
    if (Math.abs(this.stand - k) < 0.002) this.stand = k;
    this.bike?.setStand(this.stand);
  }

  /** 正在踩踏板嗎：逛島是按住；挑戰是剛踩過一腳（曲柄還在轉）。還沒選玩法就不算 */
  private isPedaling(): boolean {
    if (this.mode === 'tour')
      return this.pedaling.key || this.pedaling.pointer || this.pedaling.button;
    if (this.mode === 'challenge')
      return !!this.rhythm.foot && performance.now() / 1000 - this.rhythm.at < STROKE_SPIN;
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
    const b = this.bike!.root.position;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    if (this.showcase) return this.showcaseCamera(b, fx, fz, pos, look);
    if (this.phase === 'photo' && this.framing) {
      pos.set(...this.framing.data.cam);
      look.set(...this.framing.data.look);
      return;
    }
    // 畫面的右邊是車身的 -x
    pos.set(
      b.x - fx * CAM_BACK - fz * CAM_RIGHT,
      b.y + CAM_UP,
      b.z - fz * CAM_BACK + fx * CAM_RIGHT,
    );
    look.set(b.x + fx * 5, b.y + 1.1, b.z + fz * 5);
  }

  /**
   * 換裝：站在騎士的斜前方（車頭前 3.2、騎士右手邊 2.4）看著他。
   * 看的點往旁邊（或往下）挪一點，騎士就不會被換裝面板擋住
   */
  private showcaseCamera(b: Vector3, fx: number, fz: number, pos: Vector3, look: Vector3): void {
    // 車身的 +x 在世界座標是 (fz, -fx)；騎士的右手邊是 -x
    pos.set(b.x + fx * 3.2 - fz * 2.4, b.y + 1.8, b.z + fz * 3.2 + fx * 2.4);
    look.set(b.x, b.y + 1.0, b.z);
    const forward = look.clone().sub(pos).normalize();
    const left = new Vector3(0, 1, 0).cross(forward).normalize();
    if (this.showcase === 'side') look.addScaledVector(left, 0.9);
    else look.y -= 1.0;
  }

  private followCamera(dt: number): void {
    if (!this.bike) return;
    const pos = new Vector3();
    const look = new Vector3();
    this.desiredCamera(pos, look);
    const photo = this.phase === 'photo';
    const k = 1 - Math.exp(-dt * (this.phase === 'sailing' ? 6 : photo ? 2.4 : 3.2));
    this.camera.position.lerp(pos, k);
    this.camTarget.lerp(look, 1 - Math.exp(-dt * (photo ? 2.4 : 6)));
    this.camera.lookAt(this.camTarget);
    // 拍照時慢慢縮放到明信片的視角，拍完再放回來
    const fov = this.framing ? this.framedFov(this.framing.data) : this.baseFov;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * k;
      this.camera.updateProjectionMatrix();
    }
    // 陰影跟著車走
    const c =
      this.phase === 'sailing' && this.boat
        ? this.boat.position
        : this.bike.root.getWorldPosition(new Vector3());
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).add(SUN_OFFSET);
  }

  private snapCamera(): void {
    const pos = new Vector3();
    this.desiredCamera(pos, this.camTarget);
    this.camera.position.copy(pos);
    this.camera.lookAt(this.camTarget);
  }

  // ---------------------------------------------------------------- 日夜

  private applyMood(): void {
    this.look.apply(this.night, this.hemi, this.sun);
    const lamp = LIGHT[this.night ? 'night' : 'day'].lamp;
    this.lamps?.setIntensity(lamp);
    this.starLook.emissiveIntensity = this.night ? 1.4 : 0.5; // 晚上星星亮一點
    this.bike?.setNight(this.night);
    if (!this.sea) return;
    this.deep = this.sea.paint(this.night).horizon;
    this.scene.background = this.deep.clone();
    if (this.phase === 'sailing' && this.scene.fog) return; // 航行中的霧由 sail() 管
    this.resetFog();
  }

  private resetFog(): void {
    this.scene.fog = new Fog(this.deep.clone(), FOG_NEAR, FOG_FAR);
  }

  // ---------------------------------------------------------------- 操作

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.phase === 'sailing') return this.skipIntro();
    if (e.button === 0 && this.mode === 'tour') this.pedaling.pointer = true;
  };

  private readonly onPointerUp = (): void => {
    this.pedaling.pointer = false;
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const down = e.type === 'keydown';
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select')) return;
    if (this.phase === 'photo' && down) {
      // 拍照：空白鍵、Enter 按快門，Esc 不拍了（焦點在按鈕上時讓按鈕自己處理）。
      // 放開按鍵照常往下走：取景時放開空白鍵，拍完才不會一直踩著
      // 一路按著空白鍵騎進來的話，鍵盤自動連發的不算，要放開再按一次才拍
      if (e.repeat || target?.closest('button, a')) return;
      if (e.code === 'Space' || e.code === 'Enter') this.shutter();
      else if (e.code === 'Escape') this.skipPhoto();
      else return;
      e.preventDefault();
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
        // 岔路：數字鍵直接選第幾條（挑戰時左右鍵拿去踩踏板了）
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

/**
 * 打卡點：在哪段路的哪裡；armed 是「離開夠遠了，下次經過可以再停」，
 * want 是拍過了、但騎的人按了「再拍一張」
 */
interface Spot {
  data: SpotData;
  edge: Edge;
  /** 在 edge 上離 a 端多遠 */
  s: number;
  armed: boolean;
  want: boolean;
}

const MIST = new Color('#dfe9ef');
const SUN_OFFSET = new Vector3(-16, 30, 14);
