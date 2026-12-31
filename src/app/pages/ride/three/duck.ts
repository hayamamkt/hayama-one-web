import { Line3, MathUtils, Vector3 } from 'three';

/** 躲進地底、再冒出來各要幾秒 */
const TIME = 0.35;
/** 要多離開這麼遠才冒出來，免得在邊界一直上上下下（公尺） */
const SLACK = 0.6;

/**
 * 遊行走在馬路正中間，路只有兩公尺寬，閃不開騎士：靠近就躲進地底，等人過去再冒出來。
 * 騎士到鏡頭之間都要讓開，才不會一冒出來就貼在鏡頭上
 */
export class Duck {
  /** 露出來多少：1 是整隻在外面 */
  shown = 1;
  private down = false;
  private readonly line = new Line3();
  private readonly near = new Vector3();

  /** room 是離多近就要躲（公尺） */
  constructor(private readonly room: number) {}

  /** 整隻躲好了 */
  get hidden(): boolean {
    return this.shown === 0;
  }

  /** 牠在 at，騎士在 rider，鏡頭在 eye（只看平面上的距離） */
  update(dt: number, at: Vector3, rider: Vector3, eye: Vector3): number {
    this.line.start.copy(rider).setY(at.y);
    this.line.end.copy(eye).setY(at.y);
    this.line.closestPointToPoint(at, true, this.near);
    const level = Math.abs(rider.y - at.y) < 4; // 橋上橋下互不相干
    this.down = level && this.near.distanceTo(at) < this.room + (this.down ? SLACK : 0);
    return this.step(this.down ? -dt : dt);
  }

  /** 不用讓了，冒出來 */
  rise(dt: number): number {
    this.down = false;
    return this.step(dt);
  }

  private step(dt: number): number {
    return (this.shown = MathUtils.clamp(this.shown + dt / TIME, 0, 1));
  }
}
