import { Box3, MathUtils, type Object3D, Vector3 } from 'three';
import { Clips } from '../../../shared/three/clips';
import type { Emotes } from '../../../shared/three/emotes';
import { fitHeight, loadMob } from '../../../shared/three/mob-loader';
import { lerpAngle } from './angle';
import type { Slime } from './slime';

/**
 * 首頁的大噗溜王：平常不在。連戳史萊姆五下，牠就從路的另一頭冒出來，
 * 一步一步走到小弟旁邊，轉過來瞪你一眼，再縮回地底。
 * 走的是史萊姆散步的路線，沿途本來就沒有樹和房子。
 */
type State = 'away' | 'up' | 'walk' | 'glare' | 'down';

/** 連戳幾下、兩下之間最多隔幾秒 */
export const ANGER = 5;
const PATIENCE = 2;
/** 身高是史萊姆的幾倍 */
const TIMES = 2.4;
/** 從史萊姆前面多遠冒出來、走到多近停下來（史萊姆身高的倍數）、走多快（公尺／秒） */
const FROM = 7;
const STOP = 3.4;
const SPEED = 1.7;
/** 冒出來（縮回去）、瞪人幾秒；瞪的時候身體往前壓多少 */
const POP = 0.7;
const GLARE = 2.6;
const LEAN = 0.2;

export class KingVisit {
  readonly root: Object3D;
  private readonly clips: Clips;
  private readonly full: number;
  private readonly height: number;
  private readonly stop: number;
  private state: State = 'away';
  private left = 0;
  private gap = 0;
  private yaw = 0;

  private constructor(
    model: Object3D,
    small: number,
    private readonly slime: Slime,
    private readonly emotes: Emotes,
  ) {
    this.root = model;
    this.height = small * TIMES;
    this.stop = small * STOP;
    this.full = fitHeight(model, this.height);
    this.clips = new Clips(model);
    this.clips.play('idle');
    model.visible = false;
  }

  static async load(slime: Slime, emotes: Emotes): Promise<KingVisit | null> {
    const model = await loadMob('slime_king').catch((err: unknown) => {
      console.warn('大噗溜王沒來', err);
      return null;
    });
    const small = new Box3().setFromObject(slime.root).getSize(new Vector3()).y;
    return model && new KingVisit(model, small, slime, emotes);
  }

  get here(): boolean {
    return this.state !== 'away';
  }

  /** 出來瞪人 */
  come(): void {
    if (this.here) return;
    [this.state, this.left] = ['up', POP];
    this.gap = FROM;
    this.slime.held = true;
    this.root.visible = true;
    this.yaw = this.facing();
  }

  /** 每一格。回傳 true 表示外觀變了（減少動態效果時用：不走，直接站在旁邊瞪） */
  update(dt: number, viewer: Vector3, animate: boolean): boolean {
    if (!this.here) return false;
    if (animate) this.clips.update(dt);
    this.left -= dt;
    let grow = 1;
    switch (this.state) {
      case 'up':
        if (!animate) {
          this.gap = this.stop;
          this.glare();
          break;
        }
        grow = 1 - this.left / POP;
        if (this.left <= 0) {
          this.state = 'walk';
          this.clips.play('move');
        }
        break;
      case 'walk':
        this.gap = Math.max(this.stop, this.gap - SPEED * dt);
        this.yaw = this.facing();
        if (this.gap === this.stop) this.glare();
        break;
      case 'glare':
        if (this.left <= 0) [this.state, this.left] = ['down', animate ? POP : 0];
        break;
      case 'down':
        grow = this.left / POP;
        if (this.left > 0) break;
        this.state = 'away';
        this.root.visible = this.slime.held = false;
        return true;
    }
    const [x, z, y] = this.slime.ahead(this.gap);
    const g = MathUtils.smoothstep(grow, 0, 1);
    this.root.position.set(x, y - (1 - g) * this.height * 0.6, z);
    this.root.scale.setScalar(this.full * Math.max(g, 0.01));
    // 瞪人：轉過來看著鏡頭，身體慢慢往前壓
    const k = this.state === 'glare' ? MathUtils.smoothstep(GLARE - this.left, 0, 0.5) : 0;
    const look = Math.atan2(viewer.x - x, viewer.z - z);
    this.root.rotation.set(
      LEAN * k,
      lerpAngle(this.yaw, look, k || Number(this.state === 'down')),
      0,
      'YXZ',
    );
    return !animate;
  }

  private glare(): void {
    [this.state, this.left] = ['glare', GLARE];
    this.clips.play('idle');
    this.emotes.show('angry', this.root, this.height);
  }

  /** 朝著史萊姆 */
  private facing(): number {
    const [x, z] = this.slime.ahead(this.gap);
    const p = this.slime.root.position;
    return Math.atan2(p.x - x, p.z - z);
  }
}

/** 數連戳幾下：隔太久就重新數 */
export class Pokes {
  private count = 0;
  private last = -Infinity;

  /** 戳了一下，回傳連續第幾下 */
  add(t: number): number {
    this.count = t - this.last < PATIENCE ? this.count + 1 : 1;
    this.last = t;
    return this.count;
  }

  reset(): void {
    this.count = 0;
  }
}
