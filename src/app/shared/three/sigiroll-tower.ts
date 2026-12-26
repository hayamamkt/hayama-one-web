import {
  Box3,
  BoxGeometry,
  type Camera,
  BufferAttribute,
  type BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector2,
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

/**
 * 窩的孤島：圓圓的小丘，上面是草、邊緣一圈沙、水面下是石頭。
 * 低面數、一格一格的面，跟島的風格一樣；頂面剛好是窩的底（NEST.y）
 */
function buildIslet(): Group {
  const top = NEST.y;
  const profile: [number, number][] = [
    [0, top],
    [6.2, top],
    [8, top - 0.35],
    [9.4, top - 0.8],
    [10.4, top - 1.1],
    [11.6, top - 1.8],
    [11.2, -3.5],
    [8.5, -7],
    [0, -7],
  ];
  const lathe = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    18,
  );
  const geo: BufferGeometry = lathe.toNonIndexed();
  const pos = geo.attributes['position'] as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const grass = new Color('#8cc56f');
  const sand = new Color('#e8d9a8');
  const rock = new Color('#8a8a92');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    // 座標決定的抖動：縫線兩邊的點抖得一樣，不會裂開
    const bump = r > 0.5 && pos.getY(i) > -6.5 ? Math.sin(x * 1.7) * Math.cos(z * 1.3) * 0.35 : 0;
    pos.setY(i, pos.getY(i) + (r > 6.4 ? bump : 0));
    const y = pos.getY(i);
    if (y > top - 0.3) c.copy(grass);
    else if (y > top - 1.6) c.copy(sand);
    else c.copy(rock);
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  mat.name = 'islet';
  const mesh = new Mesh(geo, mat);
  mesh.name = 'islet_sigiroll';
  mesh.position.set(NEST.x, 0, NEST.z);
  const g = new Group();
  g.name = 'islet_sigiroll_group';
  g.add(mesh);
  return g;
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
