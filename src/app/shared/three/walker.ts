import { type Object3D, Vector3 } from 'three';
import { Clips } from './clips';
import { loadMob } from './mob-loader';

/**
 * 街機小螃蟹：電玩館前面繞圈的四腳機器人。爬一段、把腳換成輪子滑一段、再換回腳，累了就停下來東張西望。
 *
 * 模型（/models/mobs/walker.glb）帶 idle、walk、to_wheels、roll_free、to_feet 五段會用到的動畫；
 * roll_free 的輪子不會自己轉，照走了多遠轉（起步、煞車才不會打滑）。
 * 流程：idle → walk → to_wheels → roll → brake → to_feet → idle。變形的時候站在原地
 */
type State = 'idle' | 'walk' | 'to_wheels' | 'roll' | 'brake' | 'to_feet';

/** 在哪裡繞圈：圓心（地面上的點）和半徑（<島>.json 的 walker） */
export interface WalkerPath {
  at: [number, number, number];
  r: number;
}

/** 放大幾倍（原本用腳時寬 1.38 公尺，島上的建築都放大 2 倍） */
const SCALE = 2;
/** 沒放大時：爬多快腳才不會打滑、滑多快、輪子半徑（公尺） */
const WALK = 0.429;
const ROLL = 1.3;
const WHEEL = 0.125;
/** 加速、煞車的快慢（沒放大時，每秒多幾公尺／秒） */
const ACCEL = 1.2;
/** 休息、爬、滑各做多久（秒） */
const FOR = { idle: [4, 8], walk: [8, 14], roll: [8, 14] } as const;

export class Walker {
  private readonly clips: Clips;
  private readonly wheels: Object3D[];
  private readonly center: Vector3;
  private state: State = 'idle';
  private left = rand(FOR.idle);
  /** 在圓上的角度、現在多快（沒放大時）、輪子轉了多少 */
  private angle = Math.random() * Math.PI * 2;
  private speed = 0;
  private spin = 0;

  constructor(
    readonly root: Object3D,
    private readonly path: WalkerPath,
  ) {
    this.clips = new Clips(root);
    this.clips.play('idle');
    this.clips.update(0); // 減少動態時不會再更新，先擺好休息的姿勢
    this.wheels = ['FL', 'FR', 'BL', 'BR']
      .map((side) => root.getObjectByName(`Wheel${side}`))
      .filter((o) => !!o);
    this.center = new Vector3(...path.at);
    root.scale.setScalar(SCALE);
    this.place();
  }

  /** 島上沒有繞圈的地方、或模型載不到就是 null */
  static async load(path: WalkerPath | undefined): Promise<Walker | null> {
    if (!path) return null;
    const root = await loadMob('walker').catch((err: unknown) => {
      console.warn('街機小螃蟹沒來', err);
      return null;
    });
    return root && new Walker(root, path);
  }

  update(dt: number): void {
    this.clips.update(dt);
    this.left -= dt;
    switch (this.state) {
      case 'idle':
        if (this.left <= 0) this.go('walk');
        break;
      case 'walk':
        this.speed = WALK;
        if (this.left <= 0) this.go('to_wheels');
        break;
      case 'to_wheels':
        if (this.clips.done) this.go('roll');
        break;
      case 'roll':
        this.speed = Math.min(ROLL, this.speed + ACCEL * dt);
        if (this.left <= 0) this.go('brake');
        break;
      case 'brake':
        this.speed = Math.max(0, this.speed - ACCEL * dt);
        if (this.speed === 0) this.go('to_feet');
        break;
      case 'to_feet':
        if (this.clips.done) this.go('idle');
        break;
    }
    this.move(dt);
  }

  private go(state: State): void {
    this.state = state;
    if (state === 'idle' || state === 'walk' || state === 'roll') this.left = rand(FOR[state]);
    if (state === 'brake') return; // 還在滑，同一段動畫
    if (state !== 'roll') this.speed = 0;
    const once = state === 'to_wheels' || state === 'to_feet';
    this.clips.play(state === 'roll' ? 'roll_free' : state, !once);
  }

  private move(dt: number): void {
    const step = this.speed * dt;
    this.angle += (step * SCALE) / this.path.r;
    if (this.state === 'roll' || this.state === 'brake') this.spin += step / WHEEL;
    // 其他動畫會把輪子轉回 0，每一格都蓋掉，換動作時輪子才不會跳一下
    for (const wheel of this.wheels) wheel.rotation.x = this.spin;
    this.place();
  }

  /** 站在圓上，臉朝前進的方向 */
  private place(): void {
    const [sin, cos] = [Math.sin(this.angle), Math.cos(this.angle)];
    this.root.position.set(cos, 0, sin).multiplyScalar(this.path.r).add(this.center);
    this.root.rotation.y = Math.atan2(-sin, cos);
  }
}

function rand([lo, hi]: readonly [number, number]): number {
  return lo + Math.random() * (hi - lo);
}
