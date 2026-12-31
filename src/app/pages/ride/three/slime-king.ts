import { MathUtils, type Object3D, Vector3 } from 'three';
import { Clips } from '../../../shared/three/clips';
import { fitHeight, loadMob } from '../../../shared/three/mob-loader';
import { Duck } from './duck';
import { type FloorAt, RingRoad } from './ring-road';
import type { RoadNet } from './road';

/**
 * 大噗溜王：其他史萊姆的兩倍大、動作比較慢。只在史萊姆大量發生的時段來（core/site/slime-rush.ts），
 * 那時候隔一陣子從腳踏車前面的路上冒出來，
 * 沿著島最外圈的馬路（ring-road.ts）繞一圈，繞完就縮回地底。遇到騎士會先躲進地底讓路（duck.ts）。牠在外面的時候，島上的史萊姆全部排成一列跟在後面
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
/** 離騎士或鏡頭多近就躲進地底讓路（公尺） */
const ROOM = 3;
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
  private readonly duck = new Duck(ROOM);

  private constructor(
    readonly root: Object3D,
    readonly route: RingRoad,
  ) {
    this.scale = fitHeight(root, HEIGHT);
    this.clips = new Clips(root);
    this.clips.play('idle');
    root.visible = false;
  }

  /** 找不到繞島的路或模型載不到就是 null */
  static async load(net: RoadNet, floor: FloorAt): Promise<SlimeKing | null> {
    const route = RingRoad.around(net, floor);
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
    return this.state !== 'away' && !this.duck.hidden;
  }

  /** 牠現在在繞島的路上哪裡（沿著路的距離）；跟隊的史萊姆排在這後面 */
  get at(): number {
    return this.start + this.walked;
  }

  /** bike 是腳踏車、eye 是鏡頭的位置 */
  update(dt: number, bike: Vector3, eye: Vector3, animate: boolean): void {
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
    const [p, heading] = this.route.at(this.at);
    const g = MathUtils.smoothstep(grow, 0, 1) * this.duck.update(dt, p, bike, eye);
    this.root.position.set(p.x, p.y - (1 - g) * HEIGHT, p.z);
    this.root.rotation.y = heading;
    this.root.scale.setScalar(this.scale * Math.max(g, 0.01));
  }
}

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}
