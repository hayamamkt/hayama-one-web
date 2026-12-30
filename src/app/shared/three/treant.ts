import { type Object3D, Vector3 } from 'three';
import { Clips } from './clips';
import { loadMob } from './mob-loader';

/**
 * 小樹精：躲在「葉山的部屋」後面那棵大樹（bigtree）的背後，偶爾探頭出來偷看部屋。
 * 模型（/models/mobs/treant.glb）帶 idle、peek 兩段動畫：平常放 idle，隔一陣子放一次 peek。
 *
 * 站的位置：樹幹的另一邊（從部屋看過去被樹幹擋住），臉朝部屋。
 * 被點到（poke）會嚇一跳，沿著樹幹溜到看的人看不到的那一面，過幾秒探頭看看，再走回原位。
 * 首頁的島和騎車頁共用（同一個 island.glb）；別的島沒有 bigtree，就沒有小樹精
 */
/** 多高（island.glb 的單位，騎車頁的史萊姆 1.1）：身體比樹幹窄，躲得住 */
const HEIGHT = 2.2;
/** 模型站直多高 */
const MODEL_HEIGHT = 2.74;
/** 大樹樹幹底部的半徑（量 island.glb 的樹幹網格），再往外站一點 */
const TRUNK = 1.4;
const GAP = 0.35;
/** 多久探頭一次（秒） */
const PEEK_EVERY = [5, 12];
/** 被點到：嚇得跳起來幾秒、跳多高、沿著樹幹溜多快（弧度／秒）、躲幾秒、探頭時從樹幹旁邊露出多少（弧度） */
const JUMP = { time: 0.35, up: 0.7 };
const DASH = 3.4;
const STROLL = 0.9;
const HIDE = 3.2;
const PEEP = 0.95;
/** 小跑步一步多久 */
const STEP = 0.16;

/** 躲起來的過程：跳起來 → 溜到樹後面 → 躲著 → 溜到旁邊探頭 → 走回原位 */
type Scare = 'jump' | 'dash' | 'hide' | 'peep' | 'home';

export class Treant {
  private readonly clips: Clips;
  private wait = rand(PEEK_EVERY);

  private scare: Scare | null = null;
  private left = 0;
  private steps = 0;
  /** 站在樹幹的哪一邊（繞著樹幹的角度）、躲在哪一邊、原位 */
  private angle: number;
  private cover = 0;
  private readonly home: number;

  private constructor(
    readonly root: Object3D,
    private readonly trunk: Vector3,
  ) {
    this.home = this.angle = Math.atan2(root.position.x - trunk.x, root.position.z - trunk.z);
    this.clips = new Clips(root);
    this.clips.play('idle');
  }

  /**
   * 放在 island 裡那棵大樹的背後、偷看部屋。找不到樹、部屋或模型就是 null
   */
  static async load(island: Object3D): Promise<Treant | null> {
    const tree = island.getObjectByName('bigtree');
    const room = island.getObjectByName('bld_blog');
    if (!tree || !room) return null;
    const root = await loadMob('treant').catch((err: unknown) => {
      console.warn('小樹精沒來', err);
      return null;
    });
    if (!root) return null;
    const trunk = tree.getWorldPosition(new Vector3());
    const look = room.getWorldPosition(new Vector3()).sub(trunk).setY(0).normalize();
    root.scale.setScalar(HEIGHT / MODEL_HEIGHT);
    root.position.copy(trunk).addScaledVector(look, -(TRUNK + GAP));
    root.rotation.y = Math.atan2(look.x, look.z);
    return new Treant(root, trunk);
  }

  /** 被點到：躲到 viewer 看不到的那一面 */
  poke(viewer: Vector3): void {
    this.cover = Math.atan2(this.trunk.x - viewer.x, this.trunk.z - viewer.z);
    this.scare = 'jump';
    this.left = JUMP.time;
    this.clips.play('idle', true, 0.1);
  }

  update(dt: number): void {
    this.clips.update(dt);
    if (this.scare) return this.flee(dt);
    if (this.clips.playing === 'peek') {
      if (this.clips.done) this.clips.play('idle', true, 0.5);
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = rand(PEEK_EVERY);
    this.clips.play('peek', false, 0.4);
  }

  private flee(dt: number): void {
    this.left -= dt;
    switch (this.scare) {
      case 'jump': {
        const k = 1 - Math.max(0, this.left) / JUMP.time;
        this.stand(4 * k * (1 - k) * JUMP.up);
        if (this.left <= 0) this.scare = 'dash';
        break;
      }
      case 'dash':
        if (!this.walkTo(this.cover, DASH, dt)) break;
        [this.scare, this.left] = ['hide', HIDE];
        break;
      case 'hide':
        this.face(this.cover + Math.PI, dt);
        if (this.left <= 0) this.scare = 'peep';
        break;
      case 'peep':
        // 溜到樹幹旁邊、朝著看的人探頭，看完才走回去
        if (this.clips.playing === 'peek') {
          this.face(this.cover + Math.PI, dt);
          if (this.clips.done) {
            this.scare = 'home';
            this.clips.play('idle', true, 0.4);
          }
        } else if (this.walkTo(this.cover + PEEP, STROLL, dt)) this.clips.play('peek', false, 0.3);
        break;
      case 'home':
        if (!this.walkTo(this.home, STROLL, dt)) break;
        this.face(this.home + Math.PI, dt);
        if (Math.abs(wrap(this.home + Math.PI - this.root.rotation.y)) > 0.02) break;
        this.root.rotation.y = this.home + Math.PI;
        this.scare = null;
        this.wait = rand(PEEK_EVERY);
        break;
    }
  }

  /** 沿著樹幹走到那個角度，走小碎步；到了回傳 true */
  private walkTo(goal: number, speed: number, dt: number): boolean {
    const gap = wrap(goal - this.angle);
    const step = speed * dt;
    if (Math.abs(gap) <= step) {
      this.angle = goal;
      this.stand(0);
      return true;
    }
    this.angle += Math.sign(gap) * step;
    this.steps += dt;
    this.stand(Math.abs(Math.sin((this.steps / STEP) * Math.PI)) * 0.12);
    this.face(this.angle + (Math.sign(gap) * Math.PI) / 2, dt);
    return false;
  }

  private stand(up: number): void {
    const r = TRUNK + GAP;
    const { x, y, z } = this.trunk;
    this.root.position.set(x + Math.sin(this.angle) * r, y + up, z + Math.cos(this.angle) * r);
  }

  private face(yaw: number, dt: number): void {
    this.root.rotation.y += wrap(yaw - this.root.rotation.y) * (1 - Math.exp(-dt * 12));
  }
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}
