import {
  type Material,
  Mesh,
  type MeshLambertMaterial,
  type Object3D,
  QuadraticBezierCurve3,
  Vector3,
} from 'three';
import { ChargePost } from './charge-post';
import { Clips } from './clips';
import { loadMob } from './mob-loader';

/**
 * 街機小螃蟹：電玩館的四腳機器人。
 * 白天在門口繞圈：爬一段、把腳換成輪子滑一段、再換回腳，累了就停下來東張西望。
 * 晚上滑到圈圈靠電玩館那一側（GATE），倒車進充電座旁邊，換回腳、插上線打瞌睡；天亮拔線走出來。
 *
 * 模型（/models/mobs/walker.glb）帶 idle、walk、to_wheels、roll_free、to_feet 五段會用到的動畫；
 * roll_free 的輪子不會自己轉，照走了多遠轉（起步、煞車、倒車才不會打滑）。
 * 白天：idle → walk → to_wheels → roll → brake → to_feet → idle。
 * 被點到（poke）：在腳和輪子之間換一次、用輪子原地轉一圈（spin），再接著做原本的事；充電睡著時只會抖一下。
 * 晚上：to_wheels → roll（到 GATE 停）→ park → to_feet → charge；天亮：leave → walk。變形的時候站在原地
 */
type State =
  | 'idle'
  | 'walk'
  | 'to_wheels'
  | 'roll'
  | 'brake'
  | 'to_feet'
  | 'park'
  | 'charge'
  | 'leave'
  | 'spin';

/** 在哪裡繞圈、晚上停哪裡（<島>.json 的 walker） */
export interface WalkerPath {
  /** 圓心（地面上的點）和半徑 */
  at: [number, number, number];
  r: number;
  /** 晚上停的位置 [x, z]（車頭朝 +z）、充電座的位置 [x, z] */
  park: [number, number];
  post: [number, number];
}

/** 每個狀態放哪一段動畫；沒寫的照放原本那段（煞車、倒車都還在滑） */
const CLIP: Partial<Record<State, string>> = {
  idle: 'idle',
  walk: 'walk',
  to_wheels: 'to_wheels',
  roll: 'roll_free',
  to_feet: 'to_feet',
  charge: 'idle',
  leave: 'walk',
  spin: 'roll_free',
};
const ONCE = new Set<State>(['to_wheels', 'to_feet']);

/** 放大幾倍（原本用腳時寬 1.38 公尺，島上的建築都放大 2 倍） */
const SCALE = 2;
/** 沒放大時：爬多快腳才不會打滑、滑多快、倒車多快、輪子半徑（公尺） */
const WALK = 0.429;
const ROLL = 1.3;
const REVERSE = 0.4;
const WHEEL = 0.125;
/** 加速、煞車的快慢（沒放大時，每秒多幾公尺／秒）；快停好時最慢多慢（才停得到定點） */
const ACCEL = 1.2;
const CREEP = 0.04;
/** 休息、爬、滑各做多久（秒） */
const FOR = { idle: [4, 8], walk: [8, 14], roll: [8, 14] } as const;
/** 圈圈上離充電座最近的角度：在這裡離開圈圈倒車 */
const GATE = -Math.PI / 2;
const TURN = Math.PI * 2;
/** 被點到：原地轉一圈幾秒、輪子轉多快；睡著時抖幾秒 */
const SPIN = { time: 1.3, wheel: 9 };
const SHIVER = 0.9;

export class Walker {
  private readonly clips: Clips;
  private readonly wheels: Object3D[];
  /** 眼睛的材質：充電時慢慢一明一暗，像在打瞌睡 */
  private readonly eyes: MeshLambertMaterial[];
  private readonly center: Vector3;
  /** 從 GATE 倒車到停車位的路線 */
  private readonly lane: QuadraticBezierCurve3;
  private readonly post: ChargePost;
  private state: State = 'idle';
  private left = rand(FOR.idle);
  /** 在圓上的角度；離開圈圈時，倒車進去多遠（在圈圈上是 null） */
  private angle = Math.random() * TURN;
  private backed: number | null = null;
  /** 現在多快（沒放大時）、輪子轉了多少、充電了多久 */
  private speed = 0;
  private spin = 0;
  private charging = 0;
  /** 有人要上下車：停下來站好等 */
  private held = false;
  /** 被點到、還沒表演；轉了多少（弧度）、轉完接著做什麼 */
  private trick = false;
  private turned = 0;
  private after: State = 'roll';
  /** 睡著被點到：還要抖幾秒 */
  private shiver = 0;

  constructor(
    readonly root: Object3D,
    private readonly path: WalkerPath,
    private night = false,
  ) {
    this.clips = new Clips(root);
    this.wheels = ['FL', 'FR', 'BL', 'BR']
      .map((side) => root.getObjectByName(`Wheel${side}`))
      .filter((o) => !!o);
    this.eyes = glowing(root);
    this.center = new Vector3(...path.at);
    const { r, park } = path;
    const y = this.center.y;
    const gate = new Vector3(this.center.x, y, this.center.z - r);
    const bay = new Vector3(park[0], y, park[1]);
    this.lane = new QuadraticBezierCurve3(gate, new Vector3(bay.x, y, gate.z), bay);
    root.scale.setScalar(SCALE);
    // 先停好，量充電線要插在哪裡
    this.backed = this.lane.getLength();
    this.place();
    this.post = new ChargePost(new Vector3(path.post[0], y, path.post[1]), socketOf(root));
    this.settle();
  }

  /** 島上沒有繞圈的地方、或模型載不到就是 null */
  static async load(path: WalkerPath | undefined, night: boolean): Promise<Walker | null> {
    if (!path) return null;
    const root = await loadMob('walker').catch((err: unknown) => {
      console.warn('街機小螃蟹沒來', err);
      return null;
    });
    return root && new Walker(root, path, night);
  }

  /** 要放進場景的東西：小螃蟹、充電座 */
  get objects(): Object3D[] {
    return [this.root, this.post.root];
  }

  /** 天黑就回去充電、天亮就出來；instant 是不演，直接就定位（減少動態時不會更新） */
  setNight(night: boolean, instant = false): void {
    if (night === this.night) return;
    this.night = night;
    if (instant) this.settle();
  }

  /** 停下來等人上下車（在滑的話先煞車、換回腳） */
  hold(): void {
    this.held = true;
  }

  /** 人上（下）好了，馬上出發 */
  release(): void {
    this.held = false;
    if (this.state === 'idle') this.left = 0;
  }

  /** 被點到：換腳或換輪子、轉一圈（true）；充電睡著了只抖一下（false） */
  poke(): boolean {
    if (this.state === 'charge') {
      this.shiver = SHIVER;
      return false;
    }
    if (!this.night) this.trick = true; // 趕著回去充電時不表演
    return true;
  }

  /** 停好了，可以上下車 */
  get waiting(): boolean {
    return this.held && (this.state === 'idle' || this.state === 'charge');
  }

  /** 現在多快（公尺／秒） */
  get velocity(): number {
    return this.speed * SCALE;
  }

  update(dt: number): void {
    this.clips.update(dt);
    this.left -= dt;
    const { done } = this.clips;
    switch (this.state) {
      case 'idle':
        if (this.held) break;
        if (this.night || this.trick) this.go('to_wheels');
        else if (this.left <= 0) this.go('walk');
        break;
      case 'walk':
        this.speed = WALK;
        if (this.held) this.go('idle');
        else if (this.night || this.trick || this.left <= 0) this.go('to_wheels');
        break;
      case 'to_wheels':
        if (!done) break;
        if (this.trick) this.twirl('roll');
        else this.go(this.held ? 'to_feet' : 'roll');
        break;
      case 'roll':
        if (this.held || this.trick) this.go('brake');
        else if (this.night) this.rollHome(dt);
        else {
          this.speed = Math.min(ROLL, this.speed + ACCEL * dt);
          if (this.left <= 0) this.go('brake');
        }
        break;
      case 'brake':
        this.speed = Math.max(0, this.speed - ACCEL * dt);
        if (this.speed > 0) break;
        if (this.trick) this.twirl('to_feet');
        else this.go('to_feet');
        break;
      case 'to_feet':
        if (done) this.go(this.backed === null ? 'idle' : 'charge');
        break;
      case 'spin':
        this.turned = Math.min(TURN, this.turned + (TURN / SPIN.time) * dt);
        if (this.turned < TURN) break;
        this.turned = 0;
        this.go(this.held ? 'to_feet' : this.after);
        break;
      case 'park': {
        const rest = (this.lane.getLength() - (this.backed ?? 0)) / SCALE;
        this.speed = Math.min(REVERSE, this.speed + ACCEL * dt, stoppable(rest));
        if (rest < 0.001) this.go('to_feet');
        break;
      }
      case 'charge':
        if (!this.night && !this.held) this.go('leave');
        break;
      case 'leave':
        this.speed = WALK;
        if (!this.backed) {
          this.backed = null;
          this.angle = GATE;
          this.go('walk');
        }
        break;
    }
    this.shiver = Math.max(0, this.shiver - dt);
    this.move(dt);
    this.glow(dt);
  }

  /** 原地轉一圈，轉完接著 after */
  private twirl(after: State): void {
    this.trick = false;
    this.turned = 0;
    this.after = after;
    this.go('spin');
  }

  /** 滑到 GATE 剛好停住。太近煞不住就再繞一圈 */
  private rollHome(dt: number): void {
    const rest = ((mod(GATE - this.angle, TURN) || TURN) * this.path.r) / SCALE;
    const limit = stoppable(rest);
    if (rest <= CREEP * dt * 2) {
      this.angle = GATE;
      this.backed = 0;
      this.go('park');
    } else if (this.speed > limit + 0.2) {
      this.speed = Math.min(ROLL, this.speed + ACCEL * dt);
    } else {
      this.speed = Math.min(ROLL, this.speed + ACCEL * dt, limit, rest / dt);
    }
  }

  private go(state: State): void {
    this.state = state;
    if (state === 'idle' || state === 'walk' || state === 'roll') this.left = rand(FOR[state]);
    if (state !== 'brake') this.speed = 0;
    this.post.plug(state === 'charge');
    const clip = CLIP[state];
    if (clip) this.clips.play(clip, !ONCE.has(state));
  }

  /** 不演，直接就定位：晚上停好充電，白天站在圈圈上休息 */
  private settle(): void {
    this.backed = this.night ? this.lane.getLength() : null;
    this.go(this.night ? 'charge' : 'idle');
    this.clips.update(0);
    this.place();
    this.glow(0);
  }

  private move(dt: number): void {
    const step = this.speed * dt;
    const reversing = this.state === 'park';
    if (this.backed === null) this.angle += (step * SCALE) / this.path.r;
    else {
      const to = this.backed + (reversing ? step : -step) * SCALE;
      this.backed = Math.min(Math.max(to, 0), this.lane.getLength());
    }
    if (reversing) this.spin -= step / WHEEL;
    else if (this.state === 'spin') this.spin += SPIN.wheel * dt;
    else if (this.state === 'roll' || this.state === 'brake') this.spin += step / WHEEL;
    // 其他動畫會把輪子轉回 0，每一格都蓋掉，換動作時輪子才不會跳一下
    for (const wheel of this.wheels) wheel.rotation.x = this.spin;
    this.place();
  }

  /** 站在圓上、臉朝前進的方向；離開圈圈時站在倒車的路線上、車尾朝裡 */
  private place(): void {
    const { position, rotation } = this.root;
    if (this.backed === null) {
      const [sin, cos] = [Math.sin(this.angle), Math.cos(this.angle)];
      position.set(cos, 0, sin).multiplyScalar(this.path.r).add(this.center);
      rotation.y = Math.atan2(-sin, cos);
    } else {
      const k = this.backed / this.lane.getLength();
      this.lane.getPointAt(k, position);
      const back = this.lane.getTangentAt(k);
      rotation.y = Math.atan2(-back.x, -back.z);
    }
    rotation.y += (this.turned / TURN) ** 2 * (3 - (2 * this.turned) / TURN) * TURN;
    if (this.shiver > 0) rotation.y += Math.sin(this.shiver * 28) * 0.05 * (this.shiver / SHIVER);
  }

  /** 充電時眼睛和充電座的燈慢慢一明一暗 */
  private glow(dt: number): void {
    const on = this.state === 'charge';
    this.charging = on ? this.charging + dt : 0;
    const wave = 0.5 + 0.5 * Math.cos(this.charging * 1.6);
    for (const eye of this.eyes) eye.emissiveIntensity = on ? 0.15 + 0.6 * wave : 1;
    this.post.glow(on ? 0.25 + 0.65 * wave : 0.1);
  }
}

/** 剩這麼遠時，最快多快還煞得住 */
function stoppable(rest: number): number {
  return Math.max(CREEP, Math.sqrt(2 * ACCEL * Math.max(0, rest)));
}

/** 充電孔：坐墊後面（世界座標） */
function socketOf(root: Object3D): Vector3 {
  root.updateMatrixWorld(true);
  const seat = root.getObjectByName('Seat') ?? root;
  return seat.localToWorld(new Vector3(-0.1, 0.02, -0.12));
}

function glowing(root: Object3D): MeshLambertMaterial[] {
  const found = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Mesh && (o.material as Material).name === 'WalkGlow') found.add(o.material);
  });
  return [...found] as MeshLambertMaterial[];
}

function rand([lo, hi]: readonly [number, number]): number {
  return lo + Math.random() * (hi - lo);
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}
