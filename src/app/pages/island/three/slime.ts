import { MathUtils, Mesh, Vector3, type Object3D } from 'three';
import { lerpAngle } from './angle';
import { loadMob } from '../../../shared/three/mob-loader';

/**
 * 繞著廣場外圍散步的史萊姆（模型的約定見 shared/three/mob-loader.ts）。Face* 節點是表情。
 * 路線是 island.json 的 slimeWalk（Blender 腳本算好的閉合曲線，沿途不種樹、不放路燈）。
 * 戳牠一下會彈起來（模型有 FaceHurt 的話，也會露出受傷的臉）；睡著時戳牠只會翻身，不會醒。
 * 大噗溜王來瞪人的時候（king-visit.ts）站在原地等。
 * 晚上沿著路走到離稻草人最近的地方，攤平閉上眼睛睡覺，讓稻草人守夜；天亮再出發。
 */
/** 路線上的一點：x、z、地面高度（島是斜的；沒給就用 GROUND） */
type XZ = [number, number, number?];

const SCALE = 0.6;
const GROUND = 1.1;
/** 每秒走多遠 */
const SPEED = 0.75;
const POKE_TIME = 0.9;
/** 睡著被戳：翻身幾秒、左右滾多少（弧度） */
const ROLL_TIME = 1.4;
const ROLL = 0.3;
/** 天黑了趕著回去睡，走快一點 */
const HURRY = 1.8;
/** 走到床位後幾秒睡熟、天亮後幾秒醒來 */
const FALL_ASLEEP = 1.5;
const WAKE_UP = 0.8;

export class Slime {
  private pokedAt = -Infinity;
  private hurt = false;
  private night = false;
  /** 站著不走（大噗溜王來了） */
  held = false;
  /** 沿著路線走了多遠 */
  private dist = 0;
  /** 0 醒著 → 1 睡熟 */
  private sleep = 0;
  /** 關掉動畫時上一次擺的姿勢，用來判斷要不要重畫 */
  private shown = '';

  /** 路線上每一點離起點多遠（沿著路走），最後一個是繞一圈的長度 */
  private readonly along: number[];
  /** 晚上睡覺的地方：路線上離稻草人最近的點（沿著路走的距離） */
  private readonly bed: number;

  private constructor(
    readonly root: Object3D,
    private readonly faces: { normal?: Object3D; hurt?: Object3D },
    private readonly eyes: Object3D[],
    private readonly walk: XZ[],
    near: XZ,
  ) {
    this.along = [0];
    walk.forEach(([x, z], i) => {
      const [nx, nz] = walk[(i + 1) % walk.length];
      this.along.push(this.along[i] + Math.hypot(nx - x, nz - z));
    });
    const gap = ([x, z]: XZ) => Math.hypot(x - near[0], z - near[1]);
    const bed = walk.reduce((best, p, i) => (gap(p) < gap(walk[best]) ? i : best), 0);
    this.bed = this.along[bed];
  }

  /** @param near 晚上睡在路線上離這裡最近的地方 */
  static async load(walk: XZ[], near: XZ): Promise<Slime> {
    const root = await loadMob('slime');
    root.scale.setScalar(SCALE);
    const eyes = ['EyeL', 'EyeR']
      .map((n) => root.getObjectByName(n))
      .filter((e): e is Mesh => e instanceof Mesh);
    eyes.forEach(pivotAtCenter);
    const slime = new Slime(
      root,
      { normal: root.getObjectByName('FaceNormal'), hurt: root.getObjectByName('FaceHurt') },
      eyes,
      walk,
      near,
    );
    slime.setHurt(false);
    slime.update(0, 0, false);
    return slime;
  }

  /** instant：不用走回去，直接睡在床位上（剛載入時用） */
  setNight(night: boolean, instant = false): void {
    this.night = night;
    if (!instant) return;
    this.sleep = night ? 1 : 0;
    if (night) this.dist = this.bed;
  }

  /** 睡熟了 */
  get asleep(): boolean {
    return this.sleep === 1;
  }

  /** 路線上離牠 ahead 公尺的地方：[x, z, 地面高度] */
  ahead(ahead: number): [number, number, number] {
    const [x, z, y] = this.at(this.dist + ahead);
    return [x, z, y];
  }

  poke(t: number): void {
    this.pokedAt = t;
  }

  /** 每一格呼叫。回傳 true 表示外觀變了、需要重畫（給關掉動畫時用） */
  update(t: number, dt: number, animate: boolean): boolean {
    const k = (t - this.pokedAt) / POKE_TIME;
    const roll = this.asleep ? (t - this.pokedAt) / ROLL_TIME : 1;
    const poked = !this.asleep && k >= 0 && k < 1;
    this.setHurt(poked);

    if (!animate) {
      // 不動：白天站在路線上最靠近鏡頭的地方，晚上睡在床位上，都看著鏡頭
      const key = `${poked}${this.night}`;
      if (key === this.shown) return false;
      this.shown = key;
      this.sleep = this.night ? 1 : 0;
      const [x, z, y] = this.night
        ? this.at(this.bed)
        : this.walk.reduce((a, b) => (b[1] > a[1] ? b : a));
      this.root.position.set(x, y ?? GROUND, z);
      this.root.rotation.y = 0;
      this.setShape(0, this.sleep, t);
      return true;
    }
    this.shown = '';

    // 沿著路線散步，步伐時快時慢；天黑了就走捷徑回床位（可能倒著走）
    let backward = false;
    if (this.night) {
      const total = this.along[this.along.length - 1];
      const gap = MathUtils.euclideanModulo(this.bed - this.dist + total / 2, total) - total / 2;
      const step = HURRY * SPEED * dt;
      if (Math.abs(gap) > step) {
        this.dist += Math.sign(gap) * step;
        backward = gap < 0;
      } else {
        this.dist = this.bed;
        this.sleep = Math.min(1, this.sleep + dt / FALL_ASLEEP);
      }
    } else if (this.sleep > 0) {
      this.sleep = Math.max(0, this.sleep - dt / WAKE_UP);
    } else if (!this.held) {
      this.dist += SPEED * (1 + 0.46 * Math.cos(t * 0.21)) * dt;
    }

    // 一跳一跳；睡著了就攤平。被戳的時候跳高一點、轉過來看鏡頭（睡著也會被戳醒一下）
    const [x, z, ground, heading] = this.at(this.dist);
    const s = MathUtils.smoothstep(this.sleep, 0, 1);
    const hop = poked ? Math.sin(Math.PI * k) * 2.4 : Math.abs(Math.sin(t * 3.2)) * (1 - s);
    this.root.position.set(x, ground + hop * 0.3, z);
    this.root.rotation.y = poked ? 0 : lerpAngle(heading + (backward ? Math.PI : 0), 0, s);
    this.root.rotation.z = roll < 1 ? Math.sin(roll * Math.PI * 2) * ROLL * (1 - roll) : 0;
    this.setShape(poked ? 0 : 1 - hop, s, t);
    return false;
  }

  /** squash：跳到底壓扁的程度；sleep：睡得多熟（攤平、閉眼、慢慢呼吸） */
  private setShape(squash: number, sleep: number, t: number): void {
    const breathe = (Math.sin(t * 1.3) + 1) / 2;
    const wide = MathUtils.lerp(1 + squash * 0.12, 1.1 - breathe * 0.03, sleep);
    const tall = MathUtils.lerp(0.88 + (1 - squash) * 0.16, 0.8 + breathe * 0.05, sleep);
    this.root.scale.set(SCALE * wide, SCALE * tall, SCALE * wide);
    const open = this.hurt ? 1 : 1 - sleep * 0.88;
    for (const eye of this.eyes) eye.scale.y = open;
  }

  /** 沿著路線走了 dist 之後的位置與面向 */
  private at(dist: number): [number, number, number, number] {
    const total = this.along[this.along.length - 1];
    const d = ((dist % total) + total) % total;
    let i = this.along.findIndex((v) => v > d) - 1;
    if (i < 0) i = this.walk.length - 1;
    const [ax, az, ay = GROUND] = this.walk[i];
    const [bx, bz, by = GROUND] = this.walk[(i + 1) % this.walk.length];
    const f = (d - this.along[i]) / (this.along[i + 1] - this.along[i] || 1);
    return [
      ax + (bx - ax) * f,
      az + (bz - az) * f,
      ay + (by - ay) * f,
      Math.atan2(bx - ax, bz - az),
    ];
  }

  private setHurt(hurt: boolean): void {
    this.hurt = hurt;
    if (this.faces.normal) this.faces.normal.visible = !hurt;
    if (this.faces.hurt) this.faces.hurt.visible = hurt;
  }
}

/** 眼睛的原點搬到眼睛正中間（模型裡在腳底），上下壓扁才會像閉眼，而不是整個縮到地上 */
function pivotAtCenter(eye: Mesh): void {
  const geo = eye.geometry.clone();
  geo.computeBoundingBox();
  const center = geo.boundingBox!.getCenter(new Vector3());
  eye.geometry = geo.translate(-center.x, -center.y, -center.z);
  eye.position.add(center);
}
