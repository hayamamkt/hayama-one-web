import {
  Box3,
  BoxGeometry,
  type Camera,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { XZ } from './geometry';
import type { Look } from './look';
import { DragonDay } from './sigiroll/dragon-day';
import { DragonSound } from './sigiroll/dragon-sound';

/**
 * 希戟羅之塔：換掉島模型裡的舊塔（bld_sigiroll 和塔頂的骰子），塔頂住著一隻龍。
 * 龍平常蹲在塔上，不定時繞島飛兩三圈、到海上抓魚；晚上飛回海邊草地上的窩睡覺（見 sigiroll/dragon-day.js）。
 *
 * 首頁的島和騎車頁共用。塔和窩跟島一起載入；龍比較大，慢一點載好也沒關係。
 * 塔或窩載不到就留著舊塔。
 */

const MODELS = '/models/sigiroll';
/**
 * 窩：座落在北邊外海一座獨立的孤島上，離主島夠遠、藏在島的後面，騎車繞島不會看到。
 * 開口朝著主島中心（首頁從南邊看過去就是窩的正面）。
 */
const ISLET_AT = { x: -34, z: -112 };
/** 主島中心（龍繞島的圓心）：窩的開口朝向這裡 */
const HOME_CENTER = { x: 0, z: -11 };
const NEST = {
  x: ISLET_AT.x,
  y: 0.95,
  z: ISLET_AT.z,
  yaw: Math.atan2(HOME_CENTER.x - ISLET_AT.x, HOME_CENTER.z - ISLET_AT.z),
  r: 7.6,
};
/** 窩開口前面，左右這麼寬之內的樹拿掉（翅膀張開約 5 公尺） */
const RUNWAY_HALF = 6;
const RUNWAY_LENGTH = 20;
/** 繞島：圓心、半徑、高度（比電玩館的招牌高） */
const LOOP = { center: new Vector3(0, 0, -11), radius: 62, height: 34 };
/** 抓魚的地方離海岸多遠；左右這麼寬之內都要是海（俯衝時飛得很低） */
const FISHING = { offshore: 26, halfWidth: 55 };
/** 抓魚的方向要避開孤島（弧度）：俯衝時飛得很低，不能穿過島 */
const ISLET_AVOID = 0.9;
/** 龍蹲著的大小（寬、高、深），給點選和海鷗閃避用 */
const PERCHED = [9, 9, 6] as const;

/** 拿得到就能出聲：網站音效的總音量（關掉音效、還沒點過畫面是 null） */
export type AudioOut = () => { ctx: AudioContext; out: AudioNode } | null;

const loadModel = (name: string): Promise<GLTF> =>
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${MODELS}/${name}.glb`);

export class SigirollTower {
  private day: DragonDay | null = null;
  private sound: DragonSound | null = null;
  private night = false;
  /** 減少動態效果：龍不飛，白天蹲塔上、晚上睡窩裡；換日夜時重擺一次 */
  private posed: boolean | null = null;

  private constructor(
    private readonly root: Object3D,
    private readonly perch: Object3D,
    private readonly bed: Object3D,
    private readonly outline: readonly XZ[],
  ) {}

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
    // 看不見的盒子：點塔頂的龍等於點塔，海鷗也會繞過去
    const box = new Mesh(new BoxGeometry(...PERCHED));
    box.name = 'sigiroll_perched';
    box.visible = false;
    box.position.copy(perch.position).setY(perch.position.y + PERCHED[1] / 2);
    tower.add(box);
    root.add(buildIslet());
    nest.name = 'thing_sigiroll_nest';
    nest.position.set(NEST.x, NEST.y, NEST.z);
    nest.rotation.y = NEST.yaw;
    root.add(tower, nest);
    rename(tower);
    rename(nest);
    clearPlants(plants);
    plantPalms(plants);
    return new SigirollTower(root, perch, bed, outline);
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
      isNight: () => this.night,
      sound: { play: (...args) => this.sound?.play(...args) },
    });
    day.root.name = 'thing_sigiroll_dragon';
    rename(day.root);
    look.adopt(day.root);
    this.root.add(day.root);
    this.day = day;
    ready();
  }

  get dragon(): Object3D | null {
    return this.day?.root ?? null;
  }

  /** 這個位置是窩嗎：草皮不長在這裡 */
  clears(x: number, z: number): boolean {
    return Math.hypot(x - NEST.x, z - NEST.z) < NEST.r;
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
    if (animate) {
      this.day.update(dt);
      return true;
    }
    if (this.posed === this.night) return false;
    this.posed = this.night;
    this.day.pose(this.night);
    return true;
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

/** 孤島海岸線的半徑（海平面那一圈）：窩的底座（半徑約 6.6）坐在島頂的平台上 */
const SHORE_R = 11.5;
/** 孤島的輪廓：繞一圈忽大忽小，不是正圓 */
const outlineScale = (a: number): number =>
  1 + 0.13 * Math.sin(2 * a + 1) + 0.09 * Math.sin(3 * a + 2) + 0.05 * Math.sin(5 * a + 0.5);
/** 從島頂往外的剖面：[離中心（海岸線 = 1）, 高度]。平台、草坡、沙灘、水下緩坡 */
const SLOPE: readonly [number, number][] = [
  [0, NEST.y],
  [0.55, NEST.y],
  [0.72, 0.7],
  [0.86, 0.35],
  [0.96, 0.1],
  [1.04, -0.15],
  [1.2, -1.1],
  [1.45, -3.5],
  [1.6, -6],
];
const slopeAt = (t: number): number => {
  for (let i = 1; i < SLOPE.length; i++) {
    const [t1, y1] = SLOPE[i];
    if (t <= t1) {
      const [t0, y0] = SLOPE[i - 1];
      return y0 + ((y1 - y0) * (t - t0)) / (t1 - t0);
    }
  }
  return SLOPE[SLOPE.length - 1][1];
};

/**
 * 窩的孤島：圓潤不規則的小島，中間是平台（窩坐在上面），草坡慢慢降到沙灘，再緩緩沒入水裡，
 * 海岸一圈白色浪花，邊上幾顆石頭。低面數、一格一格的面，跟主島的風格一樣
 */
function buildIslet(): Group {
  const rings = 14;
  const around = 44;
  const ts = Array.from(
    { length: rings },
    (_, k) => (k / (rings - 1)) * SLOPE[SLOPE.length - 1][0],
  );
  const cols: number[] = [];
  const pos: number[] = [];
  const grass = new Color('#8cc56f');
  const sand = new Color('#ecdcae');
  const wet = new Color('#b4d9c0');
  const deep = new Color('#5aa6b4');
  const rock = new Color('#8a8a92');
  const c = new Color();
  const at = (k: number, j: number): [number, number, number] => {
    const a = (j / around) * Math.PI * 2;
    const t = ts[k];
    const r = t * SHORE_R * outlineScale(a);
    // 草坡上的小起伏（平台不動）
    const bump = t > 0.6 && t < 1 ? Math.sin(a * 7 + t * 9) * 0.12 : 0;
    return [Math.sin(a) * r, slopeAt(t) + bump, Math.cos(a) * r];
  };
  const paint = (y: number): void => {
    if (y > 0.5) c.copy(grass);
    else if (y > 0.0) c.copy(sand);
    else if (y > -1.2) c.copy(wet);
    else c.copy(deep);
  };
  const push = (v: [number, number, number]): void => {
    pos.push(...v);
    paint(v[1]);
    cols.push(c.r, c.g, c.b);
  };
  for (let k = 0; k < rings - 1; k++) {
    for (let j = 0; j < around; j++) {
      const a = at(k, j);
      const b = at(k, j + 1);
      const d = at(k + 1, j);
      const e = at(k + 1, j + 1);
      // 朝上的面（逆時針從上面看）
      push(a);
      push(d);
      push(b);
      push(b);
      push(d);
      push(e);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(cols), 3));
  geo.computeVertexNormals();
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  mat.name = 'islet';
  const g = new Group();
  g.name = 'islet_sigiroll_group';
  g.position.set(NEST.x, 0, NEST.z);
  g.add(new Mesh(geo, mat));

  // 浪花：海岸線外一圈細細的白邊（貼著海面）
  const foam: number[] = [];
  const foamCols: number[] = [];
  const white = new Color('#f4fbff');
  for (let j = 0; j < around; j++) {
    const ring = (jj: number, t: number): [number, number, number] => {
      const a = (jj / around) * Math.PI * 2;
      const r = t * SHORE_R * outlineScale(a);
      return [Math.sin(a) * r, 0.05, Math.cos(a) * r];
    };
    const [a, b, d, e] = [ring(j, 1.02), ring(j + 1, 1.02), ring(j, 1.09), ring(j + 1, 1.09)];
    for (const v of [a, d, b, b, d, e]) {
      foam.push(...v);
      foamCols.push(white.r, white.g, white.b);
    }
  }
  const fg = new BufferGeometry();
  fg.setAttribute('position', new BufferAttribute(new Float32Array(foam), 3));
  fg.setAttribute('color', new BufferAttribute(new Float32Array(foamCols), 3));
  fg.computeVertexNormals();
  const fm = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  fm.name = 'islet_foam';
  const foamMesh = new Mesh(fg, fm);
  foamMesh.castShadow = false;
  g.add(foamMesh);

  // 岸邊的石頭：背對窩開口的那半邊，大小不一
  const stones = new MeshStandardMaterial({ color: rock, roughness: 1 });
  stones.name = 'islet_stone';
  const back = NEST.yaw + Math.PI;
  const lumps: [number, number, number, number][] = [
    [-0.9, 0.98, 1.5, 0],
    [-0.4, 1.12, 1.0, 1],
    [0.3, 1.02, 1.9, 2],
    [0.9, 1.1, 1.1, 3],
    [1.6, 0.95, 1.3, 4],
    [-1.6, 1.05, 0.8, 5],
  ];
  for (const [da, t, size, seed] of lumps) {
    const a = back + da;
    const r = t * SHORE_R * outlineScale(a);
    const m = new Mesh(new IcosahedronGeometry(size, 0), stones);
    m.position.set(Math.sin(a) * r, 0.1 + size * 0.2, Math.cos(a) * r);
    m.scale.set(1.2, 0.8, 1);
    m.rotation.set(seed, seed * 2, 0);
    g.add(m);
  }
  return g;
}

/** 島的南邊（不擋窩的開口）種幾棵棕櫚：借主島棕櫚的實例，搬到孤島上 */
function plantPalms(plants: Object3D): void {
  const meshes: InstancedMesh[] = [];
  plants.traverse((obj) => {
    if (obj instanceof InstancedMesh && /Palm/.test((obj.material as { name?: string }).name ?? ''))
      meshes.push(obj);
  });
  // 樹葉和樹幹一組（數量一樣、順序一樣）
  const pairs: [InstancedMesh, InstancedMesh][] = [];
  for (let i = 0; i + 1 < meshes.length; i += 2) {
    if (meshes[i].count === meshes[i + 1].count && meshes[i].count > 0)
      pairs.push([meshes[i], meshes[i + 1]]);
  }
  if (!pairs.length) return;
  const back = NEST.yaw + Math.PI;
  const spots: [number, number, number][] = [
    [-0.55, 0.8, 0],
    [0.35, 0.86, 1],
    [1.15, 0.78, 0],
  ];
  plants.updateWorldMatrix(true, true);
  spots.forEach(([da, t, pick], n) => {
    const [leaves, trunk] = pairs[pick % pairs.length];
    const a = back + da;
    const r = t * SHORE_R * outlineScale(a);
    const target = new Vector3(NEST.x + Math.sin(a) * r, slopeAt(t), NEST.z + Math.cos(a) * r);
    // 第一棵樹站的地方（外框底部中央）
    const m = new Matrix4();
    const box = new Box3();
    trunk.getMatrixAt(0, m);
    if (!trunk.geometry.boundingBox) trunk.geometry.computeBoundingBox();
    box.copy(trunk.geometry.boundingBox!).applyMatrix4(m.premultiply(trunk.matrixWorld));
    const base = box.getCenter(new Vector3()).setY(box.min.y);
    const move = new Matrix4().makeTranslation(
      target.x - base.x,
      target.y - base.y,
      target.z - base.z,
    );
    const turn = new Matrix4().makeRotationY(n * 2.1);
    const inv = trunk.matrixWorld.clone().invert();
    for (const src of [leaves, trunk]) {
      const copy = new InstancedMesh(src.geometry, src.material, 1);
      const local = new Matrix4();
      src.getMatrixAt(0, local);
      // 世界座標：先繞著樹腳轉，再搬過去
      const around = new Matrix4()
        .makeTranslation(base.x, base.y, base.z)
        .multiply(turn)
        .multiply(new Matrix4().makeTranslation(-base.x, -base.y, -base.z));
      const world = move.clone().multiply(around).multiply(src.matrixWorld).multiply(local);
      copy.setMatrixAt(0, inv.clone().multiply(world));
      copy.instanceMatrix.needsUpdate = true;
      copy.castShadow = src.castShadow;
      copy.receiveShadow = src.receiveShadow;
      src.parent?.add(copy);
    }
  });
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
