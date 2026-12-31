import {
  Box3,
  BoxGeometry,
  type Camera,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  SkinnedMesh,
  type PerspectiveCamera,
  Vector3,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { XZ } from './geometry';
import type { Look } from './look';
import type { WalkerPath } from './walker';
import { GOBLIN_OPEN } from '../../core/site/bone-store';
import { BonePile } from './bone-pile';
import { onBurrow } from './burrow';
import { NavGrid, type NavIsland } from './nav-grid';
import { eachTree, SkyFloor } from './sky-floor';
import { DragonDay } from './sigiroll/dragon-day';
import { DragonSound } from './sigiroll/dragon-sound';

/**
 * 希戟羅之塔：換掉島模型裡的舊塔（bld_sigiroll 和塔頂的骰子），塔頂住著一隻龍。
 * 龍平常蹲在塔上，不定時沿著海岸繞島一兩圈、到海上抓魚；晚上飛回海邊草地上的窩睡覺（見 sigiroll/dragon-day.js）。
 *
 * 首頁的島和騎車頁共用。塔和窩跟島一起載入；龍比較大，慢一點載好也沒關係。
 * 塔或窩載不到就留著舊塔。
 */

const MODELS = '/models/sigiroll';
/**
 * 窩：座落在高山背面高處的一塊岩台上（岩台是 build_island.py 的 SHELF，高度要一致），
 * 騎不上去，只能從山背後的路用望遠鏡頭拍。開口朝著那條路的拍攝點。
 */
const ISLET_AT = { x: -19, z: -63 };
/** 窩的開口朝向山背面的路（望遠鏡拍窩的地方，build_island.py 的 SHELF 在山背面） */
const NEST_FACES = { x: -34.3, z: -79.8 };
const NEST = {
  x: ISLET_AT.x,
  y: 13.3,
  z: ISLET_AT.z,
  yaw: Math.atan2(NEST_FACES.x - ISLET_AT.x, NEST_FACES.z - ISLET_AT.z),
  r: 7.6,
};
/** 窩開口前面，左右這麼寬之內的樹拿掉（翅膀張開約 5 公尺） */
const RUNWAY_HALF = 6;
const RUNWAY_LENGTH = 20;
/**
 * 繞島：沿著海岸線繞整座島，高山留在圈子裡面，不用爬上去再衝下來。
 * 從上面看是順時針；回塔上從東邊進來（塔的背後就是山壁），那一側的地最低
 */
const LOOP = {
  center: new Vector3(3, 0, -32),
  radius: [80, 86] as const,
  height: 31,
  turn: -1,
  approach: new Vector3(0.92, 0, 0.4),
};
/** 抓魚的地方離海岸多遠；左右這麼寬之內都要是海（俯衝時飛得很低） */
const FISHING = { offshore: 26, halfWidth: 55 };
/** 抓魚的方向要避開窩那一邊（弧度）：窩在山上，俯衝時飛得很低，不要往山的方向俯衝 */
const ISLET_AVOID = 0.7;
/** 龍蹲著的大小（寬、高、深），給海鷗閃避用 */
const PERCHED = [9, 9, 6] as const;
export const PERCHED_BOX = 'sigiroll_perched';

/** 骨堆在塔前面的草地上，路的這一側（離塔中心多遠） */
const BONES = { x: 3.2, z: 6.2 };

/**
 * 骨頭多久堆滿一次：從頭堆大約 20 分鐘（第一次來大約 5 分鐘，見 bone-store.ts）。
 * 遇到 [小魚, 大魚, 巨大魚] 的比例（小魚整隻吞，不留骨頭）；一根骨頭堆高幾層；吃過巨大魚飽幾秒
 */
const FISH_ODDS: [number, number, number] = [0.35, 0.47, 0.18];
const LAYERS: Record<string, number> = { big: 2, huge: 3 };
const DIGEST = 180;

/** 別的島民的地盤：物件名字、半徑、圓心離物件多遠（骰子廣場、小樹精的大樹、碼頭的小舖和架子） */
const TURFS = [
  ['plaza', 11.1, 0, 0],
  ['bigtree', 3, 0, 0],
  ['dock', 8, 0, -5.5],
] as const;

/** 有人跟著飛的時候，蹲在塔上休息幾秒就再出發 */
const RIDER_REST = 3;
/** 多久看一次龍有沒有被山或房子擋住（秒） */
const PEEK_EVERY = 0.25;

/** 龍在畫面上的哪裡：中心和半徑（px） */
export interface DragonSpot {
  x: number;
  y: number;
  r: number;
}

/** 拿得到就能出聲：網站音效的總音量（關掉音效、還沒點過畫面是 null） */
export type AudioOut = () => { ctx: AudioContext; out: AudioNode } | null;

const loadModel = (name: string): Promise<GLTF> =>
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${MODELS}/${name}.glb`);

export class SigirollTower {
  /** 塔底下的魚骨堆 */
  readonly pile: BonePile;
  private day: DragonDay | null = null;
  private sound: DragonSound | null = null;
  private night = false;
  /** 減少動態效果：龍不飛，白天蹲塔上、晚上睡窩裡；換日夜時重擺一次 */
  private posed: boolean | null = null;
  private readonly terrain: Mesh[] = [];
  private heights: Map<string, { y: number; d: number }> | null = null;
  private skyFloor: SkyFloor | null = null;
  /** 龍蹲著多高（公尺）：換了模型，鏡頭的遠近跟著變 */
  private height: number = PERCHED[1];
  /** 有人跟著飛；在塔上等了多久、下一趟去哪 */
  private rider = false;
  private waited = 0;
  private errand: 'loop' | 'hunt' = 'loop';
  private animated = false;
  private hidden = true;
  private peekIn = 0;

  private constructor(
    private readonly root: Object3D,
    private readonly perch: Object3D,
    private readonly bed: Object3D,
    private readonly outline: readonly XZ[],
    private readonly plants: Object3D,
  ) {
    this.pile = new BonePile(new Vector3());
  }

  static load(): Promise<[GLTF, GLTF] | null> {
    return Promise.all([loadModel('tower'), loadModel('nest')]).catch((err: unknown) => {
      console.warn('希戟羅之塔沒來，留著舊塔', err);
      return null;
    });
  }

  /**
   * 島載好之後、換材質（Look.adopt）之前呼叫。島上沒有舊塔（別座島）就是 null。
   * @param root 島的模型
   * @param plants 樹和花（GPU instancing）
   * @param outline 海岸線
   */
  static install(
    models: [GLTF, GLTF] | null,
    root: Object3D,
    plants: Object3D,
    outline: readonly XZ[],
  ): SigirollTower | null {
    const old = root.getObjectByName('bld_sigiroll');
    if (!models || !old) return null;
    const [tower, nest] = models.map((m) => m.scene);
    const perch = tower.getObjectByName('sigiroll_tower_perch');
    const bed = nest.getObjectByName('sigiroll_nest_bed');
    if (!perch || !bed) return null;

    // 位置照舊塔的（舊塔底座埋進地裡 0.2）
    root.updateWorldMatrix(false, true);
    const was = new Box3().setFromObject(old);
    const at = was.getCenter(new Vector3()).setY(was.min.y + 0.2);
    old.removeFromParent();
    root.getObjectByName('bld_sigiroll_dice')?.removeFromParent();
    tower.name = 'bld_sigiroll'; // 名字照舊：點選、拍照的景點、小地圖都認這個
    tower.position.copy(at);
    // 看不見的盒子：海鷗會繞過塔頂的龍
    const box = new Mesh(new BoxGeometry(...PERCHED));
    box.name = PERCHED_BOX;
    box.visible = false;
    box.position.copy(perch.position).setY(perch.position.y + PERCHED[1] / 2);
    tower.add(box);
    nest.name = 'thing_sigiroll_nest';
    nest.position.set(NEST.x, NEST.y, NEST.z);
    nest.rotation.y = NEST.yaw;
    root.add(tower, nest);
    rename(tower);
    rename(nest);
    clearPlants(plants);
    const land = new SigirollTower(root, perch, bed, outline, plants);
    // 地形網格（匯出後常被改名，材質名還叫 terrain）：龍飛過山要量地面高度
    root.traverse((o) => {
      const m = (o as Mesh).material as { name?: string } | undefined;
      if ((o as Mesh).isMesh && (o.name === 'terrain' || m?.name === 'terrain'))
        land.terrain.push(o as Mesh);
    });

    const [x, z] = [at.x + BONES.x, at.z + BONES.z];
    land.pile.at.set(x, land.groundAt(x, z), z);
    land.pile.root.position.copy(land.pile.at);
    if (GOBLIN_OPEN) root.add(land.pile.root);
    return land;
  }

  /** 島民走路用的格子圖。別的島民的地盤圍起來不進去；more 是這一頁才有的 */
  survey(walker?: WalkerPath, more: NavIsland['keepOut'] = []): Promise<NavGrid> {
    const { root, plants, terrain, pile } = this;
    const keepOut = [...more, { x: pile.at.x, z: pile.at.z, r: 1 }];
    if (walker) keepOut.push({ x: walker.at[0], z: walker.at[2], r: walker.r + 2 });
    for (const [name, r, dx, dz] of TURFS) {
      const o = root.getObjectByName(name);
      if (o) keepOut.push({ x: o.position.x + dx, z: o.position.z + dz, r });
    }
    return NavGrid.survey({ root, plants, terrain, keepOut });
  }

  /** 載入龍。look 換材質；ready 在龍進場之後呼叫（重新套用白天晚上） */
  async addDragon(look: Look, ready: () => void): Promise<void> {
    const gltf = await loadModel('dragon').catch(
      (err: unknown) => (console.warn('龍沒來', err), null),
    );
    if (!gltf) return;
    const day = new DragonDay(gltf, {
      perch: this.perch,
      nest: this.bed,
      ...LOOP,
      sea: () => this.fishingSpot(),
      ground: (x, z) => this.groundAt(x, z),
      isNight: () => this.night,
      sound: { play: (...args) => this.sound?.play(...args) },
      fish: FISH_ODDS,
      digest: DIGEST,
      ...(GOBLIN_OPEN && {
        onToss: (bone, clink) => this.pile.drop(bone, clink, LAYERS[this.dragonJob ?? 'big']),
      }),
    });
    day.root.name = 'thing_sigiroll_dragon';
    rename(day.root);
    look.adopt(day.root);
    this.root.add(day.root);
    const bone = gltf.scene.getObjectByName('dragon_fishbone');
    if (GOBLIN_OPEN && bone) this.pile.stock(bone);
    day.pose(false);
    this.height = standingHeight(day.root) || PERCHED[1];
    day.pose(this.night);
    this.day = day;
    void this.floor; // 高度圖先算好，第一次起飛才不會頓一下
    ready();
  }

  /** 龍現在在抓哪種魚（沒抓是 null）；拍照評語看這個 */
  get dragonJob(): 'small' | 'big' | 'huge' | 'lost' | null {
    return this.day?.job ?? null;
  }

  get dragon(): Object3D | null {
    return this.day?.root ?? null;
  }

  /** 龍的身體中間（世界座標） */
  heart(out: Vector3): Vector3 {
    return out.copy(this.day!.root.position).setY(this.day!.root.position.y + this.height * 0.5);
  }

  /** 龍面向哪邊、多高、是不是停在塔上（跟拍的鏡頭用） */
  get pose(): { yaw: number; height: number; still: boolean } {
    return {
      yaw: this.day!.root.rotation.y,
      height: this.height,
      still: this.day!.doing !== 'fly',
    };
  }

  /** 天上的鏡頭最低能飛多低（地面、樹、建築） */
  get floor(): SkyFloor {
    if (this.skyFloor) return this.skyFloor;
    const roofs: Box3[] = [];
    const tall: Box3[] = []; // 大樹底下看得到小樹精，算樹不算建築
    this.root.updateWorldMatrix(false, true);
    for (const o of this.root.children) {
      if (!/^bld_(?!boat|bike)|^bigtree$/.test(o.name)) continue;
      const box = new Box3();
      o.traverse((m) => {
        if (m instanceof Mesh && m.name !== PERCHED_BOX) box.expandByObject(m, true);
      });
      (o.name === 'bigtree' ? tall : roofs).push(box);
    }
    const trees = new Map<string, number>();
    const plant = (box: Box3) => {
      for (let x = box.min.x; x <= box.max.x + CELL / 2; x += CELL)
        for (let z = box.min.z; z <= box.max.z + CELL / 2; z += CELL) {
          const key = cellOf(x, z);
          trees.set(key, Math.max(trees.get(key) ?? -Infinity, box.max.y));
        }
    };
    eachTree(this.plants, plant);
    tall.forEach(plant);
    return (this.skyFloor = new SkyFloor(
      (x, z) => this.groundAt(x, z),
      (x, z) => trees.get(cellOf(x, z)) ?? -Infinity,
      roofs,
    ));
  }

  // ---- 點龍、跟著龍飛 ----

  /** 現在可以跟著龍飛嗎：晚上睡覺不行；減少動態效果時龍不飛，也不行 */
  get canFollow(): boolean {
    return !!this.day && !this.night && this.animated && this.day.doing !== 'sleep';
  }

  get asleep(): boolean {
    return this.day?.doing === 'sleep';
  }

  /** 睡著被點到：翻身、打呼 */
  snore(): void {
    this.day?.snore();
  }

  /**
   * 有人要跟著飛：蹲在塔上的話馬上起飛（繞島或抓魚），之後休息一下就再出發。
   * off 是下車了，龍照自己的步調過日子
   */
  follow(on: boolean): void {
    this.rider = on;
    this.waited = 0;
    if (!on) return this.day?.ask(null);
    this.errand = Math.random() < 0.5 ? 'loop' : 'hunt';
    if (this.day?.doing === 'perch') this.depart();
  }

  /** 出發：繞島和抓魚輪流；吃過巨大魚就只繞島 */
  private depart(): void {
    if (!this.day) return;
    this.day.ask(this.day.full ? 'loop' : this.errand, true);
    this.errand = this.errand === 'loop' ? 'hunt' : 'loop';
    this.waited = 0;
  }

  /** 龍在畫面上的哪裡；在畫面外、被山或房子擋住是 null。w、h 是畫面大小（px） */
  spot(camera: PerspectiveCamera, w: number, h: number): DragonSpot | null {
    if (!this.day) return null;
    const at = this.heart(new Vector3());
    if (this.peekIn <= 0) {
      this.peekIn = PEEK_EVERY;
      this.hidden = this.floor.hides(camera.position, at, this.height * 0.8);
    }
    if (this.hidden) return null;
    const px = h / 2 / Math.tan((camera.fov * Math.PI) / 360); // 1 公尺外、1 公尺大是幾 px
    const r = (this.height * 0.55 * px) / camera.position.distanceTo(at);
    const p = at.project(camera);
    if (p.z > 1 || Math.abs(p.x) > 0.97 || Math.abs(p.y) > 0.95) return null;
    return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, r };
  }

  /** 這個位置是窩、或哥布林的洞口嗎：草皮不長在這裡 */
  clears(x: number, z: number): boolean {
    return Math.hypot(x - NEST.x, z - NEST.z) < NEST.r || (GOBLIN_OPEN && onBurrow(x, z));
  }

  setNight(night: boolean): void {
    this.night = night;
  }

  /**
   * 每一格。animate 是 false（減少動態）時龍只擺好姿勢；回傳 true 表示要重畫。
   * near：鏡頭離龍這麼近以內最大聲
   */
  update(dt: number, animate: boolean, camera: Camera, audio: AudioOut, near: number): boolean {
    if (!this.day) return false;
    if (!this.sound) {
      const out = audio();
      if (out) {
        this.sound = new DragonSound(camera, { volume: 1, near, out: out.out });
        this.sound.unlock();
      }
    }
    this.animated = animate;
    this.peekIn -= dt;
    if (animate) {
      if (this.rider && !this.night && this.day.doing === 'perch') {
        this.waited += dt;
        if (this.waited > RIDER_REST) this.depart();
      }
      this.day.update(dt);
      this.pile.update(dt);
      return true;
    }
    if (this.posed === this.night) return false;
    this.posed = this.night;
    this.day.pose(this.night);
    return true;
  }

  /** 這個位置的地面高度（2 公尺一格）；沒有地面是 -Infinity */
  private groundAt(x: number, z: number): number {
    this.heights ??= heightGrid(this.terrain);
    return this.heights.get(cellOf(x, z))?.y ?? -Infinity;
  }

  /** 島外隨便一個方向的海上：跟上次至少差 60 度，左右一大段都離岸夠遠 */
  private angle = Math.random() * Math.PI * 2;
  private fishingSpot(): Vector3 {
    const islet = Math.atan2(NEST.x - LOOP.center.x, NEST.z - LOOP.center.z);
    do {
      this.angle += Math.PI / 3 + Math.random() * ((Math.PI * 4) / 3);
    } while (
      Math.abs(Math.atan2(Math.sin(this.angle - islet), Math.cos(this.angle - islet))) < ISLET_AVOID
    );
    const { center } = LOOP;
    const dx = Math.sin(this.angle);
    const dz = Math.cos(this.angle);
    let shore = 0;
    for (const [x, z] of this.outline) {
      const px = x - center.x;
      const pz = z - center.z;
      if (Math.abs(px * dz - pz * dx) < FISHING.halfWidth)
        shore = Math.max(shore, px * dx + pz * dz);
    }
    const d = shore + FISHING.offshore;
    return new Vector3(center.x + dx * d, 0, center.z + dz * d);
  }
}

/** 地面高度的格子多大（公尺） */
const CELL = 2;
const cellOf = (x: number, z: number) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;

/**
 * 地形每一格的高度：頂點掃一遍，記離格子中心最近的那個（頂點 0.6 公尺一個，夠密）。
 * 以前是用射線一格一格量，地形有 14 萬個三角形，龍起飛前算路線要量幾千次，整個畫面會凍住好幾秒
 */
function heightGrid(terrain: readonly Mesh[]): Map<string, { y: number; d: number }> {
  const grid = new Map<string, { y: number; d: number }>();
  const p = new Vector3();
  for (const mesh of terrain) {
    mesh.updateWorldMatrix(true, false);
    const at = mesh.geometry.attributes['position']!;
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
      const d = Math.hypot(
        p.x - Math.round(p.x / CELL) * CELL,
        p.z - Math.round(p.z / CELL) * CELL,
      );
      const key = cellOf(p.x, p.z);
      const cell = grid.get(key);
      if (!cell) grid.set(key, { y: p.y, d });
      else if (d < cell.d) [cell.y, cell.d] = [p.y, d];
    }
  }
  return grid;
}

/** 蹲著的龍多高：只量看得到的（手上的魚平常藏著，不算） */
function standingHeight(dragon: Object3D): number {
  dragon.updateMatrixWorld(true);
  const box = new Box3();
  const visit = (o: Object3D) => {
    if (!o.visible) return;
    if (o instanceof Mesh) {
      o.geometry.computeBoundingBox();
      if (o instanceof SkinnedMesh) o.computeBoundingBox();
      box.union(
        (o instanceof SkinnedMesh ? o.boundingBox! : o.geometry.boundingBox!)
          .clone()
          .applyMatrix4(o.matrixWorld),
      );
    }
    o.children.forEach(visit);
  };
  visit(dragon);
  return box.isEmpty() ? 0 : box.max.y - box.min.y;
}

/** 交接的發光材質叫 neon_8A63FF；這裡不要霓虹燈的閃爍，改用舊塔符號窗的名字（白天微亮、晚上亮） */
function rename(root: Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || Array.isArray(obj.material)) return;
    if (/^neon_/i.test(obj.material.name)) obj.material.name = 'window_sigil';
  });
}

/**
 * 窩底下、和窩開口前面（龍低低飛進來的那條路）的草、花、樹縮成 0。
 * 用模型的外框找位置：壓縮過的模型原點會偏掉，實例的原點不等於樹站的地方
 */
function clearPlants(plants: Object3D): void {
  const m = new Matrix4();
  const box = new Box3();
  const c = new Vector3();
  const zero = new Matrix4().makeScale(0, 0, 0);
  const fx = Math.sin(NEST.yaw);
  const fz = Math.cos(NEST.yaw);
  plants.updateWorldMatrix(false, true);
  plants.traverse((obj) => {
    if (!(obj instanceof InstancedMesh)) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    let changed = false;
    const tree = /Tree|Palm/.test((obj.material as { name?: string }).name ?? '');
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      box.copy(obj.geometry.boundingBox!).applyMatrix4(m.premultiply(obj.matrixWorld));
      box.getCenter(c);
      const dx = c.x - NEST.x;
      const dz = c.z - NEST.z;
      const ahead = dx * fx + dz * fz;
      const inWay =
        tree && ahead > 0 && ahead < RUNWAY_LENGTH && Math.abs(dx * fz - dz * fx) < RUNWAY_HALF;
      if (!inWay && Math.hypot(dx, dz) > NEST.r + (tree ? 2 : 0.3)) continue;
      obj.setMatrixAt(i, zero);
      changed = true;
    }
    if (changed) obj.instanceMatrix.needsUpdate = true;
  });
}
