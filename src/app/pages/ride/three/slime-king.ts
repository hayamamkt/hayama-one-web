import { MathUtils, type Object3D, Vector3 } from 'three';
import { Clips } from '../../../shared/three/clips';
import { fitHeight, loadMob } from '../../../shared/three/mob-loader';
import type { RoadNet } from './road';

/**
 * 大噗溜王：其他史萊姆的兩倍大、動作比較慢。只在史萊姆大量發生的時段來（core/site/slime-rush.ts），
 * 那時候隔一陣子從腳踏車前面的路上冒出來，
 * 沿著島最外圈的路繞一圈，繞完就縮回地底。牠在外面的時候，島上的史萊姆全部排成一列跟在後面
 * （跟隊的部分在 ride-slimes.ts）。
 *
 * 模型（/models/mobs/slime_king.glb）帶 idle、move 兩段動畫：走路放 move，冒出來、縮回去放 idle。
 */
type State = 'away' | 'up' | 'march' | 'down';

/** 多高（騎車頁的史萊姆 1.1，噗溜王兩倍大，再加一頂皇冠） */
const HEIGHT = 2.6;
/** 走多快（史萊姆逛街 0.7，但牠要繞一整圈） */
const SPEED = 1.4;
/** 冒出來、縮回去幾秒 */
const POP = 1.2;
/** 第一次多久之後出現、之後每隔多久出現一次（秒） */
const FIRST = [25, 50];
const AGAIN = [150, 300];
/** 在腳踏車前面多遠（沿著繞島的路）冒出來 */
const AHEAD = 18;

export class SlimeKing {
  private state: State = 'away';
  private left = rand(FIRST);
  /** 沿著繞島的路走了多遠（從冒出來的地方算） */
  private walked = 0;
  private start = 0;
  private readonly clips: Clips;
  private readonly scale: number;

  private constructor(
    readonly root: Object3D,
    readonly route: Ring,
  ) {
    this.scale = fitHeight(root, HEIGHT);
    this.clips = new Clips(root);
    this.clips.play('idle');
    root.visible = false;
  }

  /** 找不到繞島的路或模型載不到就是 null */
  static async load(net: RoadNet, floor: FloorAt): Promise<SlimeKing | null> {
    const route = Ring.around(net, floor);
    if (!route) return null;
    const root = await loadMob('slime_king').catch((err: unknown) => {
      console.warn('大噗溜王沒來', err);
      return null;
    });
    return root && new SlimeKing(root, route);
  }

  /** 正在遊行（其他史萊姆要跟著） */
  get marching(): boolean {
    return this.state === 'up' || this.state === 'march';
  }

  /** 看得到牠（拍照的候選） */
  get visible(): boolean {
    return this.state !== 'away';
  }

  /** 牠現在在繞島的路上哪裡（沿著路的距離）；跟隊的史萊姆排在這後面 */
  get at(): number {
    return this.start + this.walked;
  }

  update(dt: number, bike: Vector3, animate: boolean): void {
    this.clips.update(animate ? dt : 0);
    this.left -= dt;
    switch (this.state) {
      case 'away':
        if (this.left > 0) return;
        this.start = this.route.nearest(bike) + AHEAD;
        this.walked = 0;
        [this.state, this.left] = ['up', POP];
        this.root.visible = true;
        break;
      case 'up':
        if (this.left <= 0) [this.state, this.left] = ['march', Infinity];
        break;
      case 'march':
        if (animate) this.walked += SPEED * dt;
        this.clips.play('move');
        if (this.walked >= this.route.length) {
          [this.state, this.left] = ['down', POP];
          this.clips.play('idle');
        }
        break;
      case 'down':
        if (this.left > 0) break;
        [this.state, this.left] = ['away', rand(AGAIN)];
        this.root.visible = false;
        return;
    }
    // 冒出來、縮回去：從地底長出來
    const grow =
      this.state === 'up' ? 1 - this.left / POP : this.state === 'down' ? this.left / POP : 1;
    const g = MathUtils.smoothstep(grow, 0, 1);
    const [p, heading] = this.route.at(this.at);
    this.root.position.set(p.x, p.y - (1 - g) * HEIGHT, p.z);
    this.root.rotation.y = heading;
    this.root.scale.setScalar(this.scale * Math.max(g, 0.01));
  }
}

/** (x, z) 這裡、高度 near 附近踩得到的表面多高；沒有就是 -Infinity */
export type FloorAt = (x: number, z: number, near: number) => number;

/**
 * 繞島一圈的路：把路網每隔幾公尺取一點，照「在島中心的哪個方向」分成一格一格，
 * 每格挑離中心最遠的那一點，依方向串起來就是最外圈。路網不用真的有一條環島路
 */
export class Ring {
  private readonly points: Vector3[];
  private readonly cum: number[] = [0];

  private constructor(
    points: Vector3[],
    private readonly floor: FloorAt,
  ) {
    this.points = points;
    points.forEach((p, i) =>
      this.cum.push(this.cum[i] + p.distanceTo(points[(i + 1) % points.length])),
    );
  }

  static around(net: RoadNet, floor: FloorAt, bins = 40, step = 2): Ring | null {
    const all: Vector3[] = [];
    for (const edge of net.edges)
      for (let s = 0; s <= edge.length; s += step) all.push(new Vector3(...edge.at(s)));
    if (all.length < bins) return null;
    const center = all.reduce((c, p) => c.add(p), new Vector3()).divideScalar(all.length);
    const best: (Vector3 | undefined)[] = new Array(bins);
    const reach = (p: Vector3) => Math.hypot(p.x - center.x, p.z - center.z);
    for (const p of all) {
      const a = Math.atan2(p.z - center.z, p.x - center.x);
      const i = Math.floor(((a + Math.PI) / (2 * Math.PI)) * bins) % bins;
      const b = best[i];
      if (!b || reach(p) > reach(b)) best[i] = p;
    }
    const ring = best.filter((p): p is Vector3 => !!p);
    return ring.length >= bins / 2 ? new Ring(ring, floor) : null;
  }

  /** 繞一圈多長 */
  get length(): number {
    return this.cum[this.cum.length - 1];
  }

  /** 沿著路 d 的位置、面向（d 可以超過一圈或是負的） */
  at(d: number): [Vector3, number] {
    const total = this.length;
    const s = MathUtils.euclideanModulo(d, total);
    let i = this.cum.findIndex((v) => v > s) - 1;
    if (i < 0) i = this.points.length - 1;
    const a = this.points[i];
    const b = this.points[(i + 1) % this.points.length];
    const f = (s - this.cum[i]) / (this.cum[i + 1] - this.cum[i] || 1);
    // 兩點之間是直線，坡上會離地：踩在看得到的路面上
    const p = a.clone().lerp(b, f);
    const y = this.floor(p.x, p.z, p.y);
    if (Number.isFinite(y)) p.y = y;
    return [p, Math.atan2(b.x - a.x, b.z - a.z)];
  }

  /** 路上離 p 最近的地方（沿著路的距離） */
  nearest(p: Vector3): number {
    let best = 0;
    this.points.forEach((q, i) => {
      if (q.distanceToSquared(p) < this.points[best].distanceToSquared(p)) best = i;
    });
    return this.cum[best];
  }
}

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}
