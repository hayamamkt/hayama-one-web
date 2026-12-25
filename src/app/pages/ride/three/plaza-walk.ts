import { type Object3D, type Scene, Vector3 } from 'three';
import type { PlazaArea } from '../../../shared/three/dice-fountain';
import type { Bike } from './bike';
import type { Rider } from './rider';

/**
 * 下車逛骰子廣場：腳踏車停在路邊的定點，騎士下車，沿著石板走道走進廣場，在噴水池邊走來走去、許願；
 * 要走了就走回腳踏車、跨上去繼續騎。一路上騎士放在場景裡（世界座標），腳踏車立著腳架在路邊等。
 * 走的範圍：廣場的圓盤（扣掉水池和塔）、通到路邊的走道、停車處旁邊一小圈。
 */

/** 走路多快（公尺／秒，照身高縮放）、轉身多快（弧度／秒） */
const PACE = 1.7;
const TURN = 2.4;
/** 停車處旁邊可以走的半徑、站在腳踏車旁邊多遠 */
const START_R = 2.6;
const BIKE_BESIDE = 0.45;
/** 離池邊多近算「在池邊」，可以許願 */
export const POOL_REACH = 6.6;

const UP = new Vector3(0, 1, 0);

/** 長椅：中心、長邊的方向（單位向量）、半長、半寬、椅面離地的高度（世界座標） */
export interface Bench {
  x: number;
  z: number;
  ax: number;
  az: number;
  hl: number;
  hw: number;
  seatY: number;
}
/** 人的身體多寬（離長椅、水池要留的距離）、離多近可以坐下 */
const BODY = 0.35;
const SIT_REACH = 0.9;
/** 坐著的時候臀部離腳底多高（照身高縮放） */
const HIP = 0.42;

export class PlazaWalk {
  /** 方向輸入：forward 前進（1）後退（-1）、turn 轉向（1 往左、-1 往右） */
  input = { forward: 0, turn: 0 };
  yaw: number;
  private readonly body: Object3D;
  private back: Vector3[] | null = null;
  /** 坐在哪張長椅上（沒坐就是 null）、坐下前站的地方 */
  private seat: Bench | null = null;
  private readonly tmp = new Vector3();

  private constructor(
    private readonly rider: Rider,
    private readonly bike: Bike,
    private readonly area: PlazaArea,
    private readonly benches: readonly Bench[],
  ) {
    this.body = rider.root;
    const to = area.center.clone().sub(bike.root.position);
    this.yaw = Math.atan2(to.x, to.z);
  }

  /** 騎士下車。沒有騎士（還在換裝）就是 null */
  static start(
    bike: Bike,
    scene: Scene,
    area: PlazaArea,
    benches: readonly Bench[] = [],
  ): PlazaWalk | null {
    const rider = bike.lend();
    if (!rider) return null;
    const walk = new PlazaWalk(rider, bike, area, benches);
    scene.add(rider.root);
    rider.root.position.copy(walk.besideBike());
    walk.place(rider.root.position.x, rider.root.position.z);
    walk.face();
    return walk;
  }

  get focus(): Object3D {
    return this.body;
  }

  /** 騎士的頭（世界座標） */
  head(out: Vector3): Vector3 {
    return (this.body.getObjectByName('Head') ?? this.body).getWorldPosition(out);
  }

  get position(): Vector3 {
    return this.body.position;
  }

  /** 在池邊嗎（可以許願） */
  get atPool(): boolean {
    const { x, z } = this.body.position;
    return !this.back && Math.hypot(x - this.area.center.x, z - this.area.center.z) < POOL_REACH;
  }

  /** 要走了：廣場上任何地方都能上車，車直接到身邊，不用走回圓圈 */
  leave(): void {
    if (this.back) return;
    this.input = { forward: 0, turn: 0 };
    this.seat = null;
    const spot = this.besideBike();
    this.place(spot.x, spot.z);
    this.back = [spot];
  }

  /** 每一格叫一次；回到腳踏車上了就回傳 true */
  update(dt: number): boolean {
    if (this.back) return this.walkBack(dt);
    if (this.seat) {
      // 坐著：按前進、後退就起身
      this.rider.ride(0, 0, 0);
      if (this.input.forward !== 0) this.standUp();
      return false;
    }
    const { forward, turn } = this.input;
    this.yaw += turn * TURN * dt;
    const step = forward * PACE * this.rider.eye * dt;
    if (step !== 0) {
      const p = this.body.position;
      const nx = p.x + Math.sin(this.yaw) * step;
      const nz = p.z + Math.cos(this.yaw) * step;
      if (this.valid(nx, nz)) this.place(nx, nz);
      else if (this.valid(nx, p.z)) this.place(nx, p.z);
      else if (this.valid(p.x, nz)) this.place(p.x, nz);
    }
    this.rider.stroll(dt, Math.abs(step));
    this.face();
    return false;
  }

  // ---------------------------------------------------------------- 範圍

  private valid(x: number, z: number): boolean {
    const { center, radius, keepOut, mouth, stop, halfWidth } = this.area;
    const d = Math.hypot(x - center.x, z - center.z);
    if (d < keepOut) return false;
    if (this.benches.some((b) => this.inBench(b, x, z, BODY))) return false;
    if (d <= radius - 0.3) return true;
    if (Math.hypot(x - stop.x, z - stop.z) < START_R) return true;
    // 走道：口子到停車處這條線段兩側
    const dx = stop.x - mouth.x;
    const dz = stop.z - mouth.z;
    const k = Math.max(
      0,
      Math.min(1, ((x - mouth.x) * dx + (z - mouth.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    return Math.hypot(x - mouth.x - dx * k, z - mouth.z - dz * k) <= halfWidth - 0.25;
  }

  /** 點 (x, z) 在長椅（外擴 margin）裡面嗎 */
  private inBench(b: Bench, x: number, z: number, margin: number): boolean {
    const dx = x - b.x;
    const dz = z - b.z;
    const along = dx * b.ax + dz * b.az;
    const across = -dx * b.az + dz * b.ax;
    return Math.abs(along) < b.hl + margin && Math.abs(across) < b.hw + margin;
  }

  /** 走到長椅旁邊（不是坐著、也不是正在走回車子）就回傳那張椅子，可以坐下 */
  get benchNear(): Bench | null {
    if (this.back || this.seat) return null;
    const { x, z } = this.body.position;
    return this.benches.find((b) => this.inBench(b, x, z, BODY + SIT_REACH)) ?? null;
  }

  get sitting(): boolean {
    return this.seat !== null;
  }

  /** 坐下：坐在椅面中間，面向水池（背對外面） */
  sit(): void {
    const b = this.benchNear;
    if (!b) return;
    this.input = { forward: 0, turn: 0 };
    this.seat = b;
    // 面向水池
    const c = this.area.center;
    this.yaw = Math.atan2(c.x - b.x, c.z - b.z);
    this.body.position.set(b.x, b.seatY - HIP * this.rider.eye, b.z);
    this.face();
    this.rider.ride(0, 0, 0);
  }

  /** 起身：站到椅子前面（面向水池那一側） */
  standUp(): void {
    const b = this.seat;
    if (!b) return;
    this.seat = null;
    const c = this.area.center;
    const side = Math.sign((c.x - b.x) * -b.az + (c.z - b.z) * b.ax) || 1;
    const nx = -b.az * side;
    const nz = b.ax * side;
    const out = b.hw + BODY + 0.3;
    const front = { x: b.x + nx * out, z: b.z + nz * out };
    const back = { x: b.x - nx * out, z: b.z - nz * out };
    const useFront = this.valid(front.x, front.z);
    const spot = useFront ? front : back;
    this.place(spot.x, spot.z);
    const k = useFront ? 1 : -1;
    this.yaw = Math.atan2(nx * k, nz * k);
    this.face();
    this.rider.stroll(0, 0);
  }

  /** 腳下的高度：廣場是鋪面，走道一路緩緩接到路邊 */
  private groundAt(x: number, z: number): number {
    const { center, radius, mouth, stop, surfaceY } = this.area;
    if (Math.hypot(x - center.x, z - center.z) <= radius - 0.2) return surfaceY;
    const dx = stop.x - mouth.x;
    const dz = stop.z - mouth.z;
    const k = Math.max(
      0,
      Math.min(1, ((x - mouth.x) * dx + (z - mouth.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    return surfaceY + (stop.y - surfaceY) * k;
  }

  private place(x: number, z: number): void {
    this.body.position.set(x, this.groundAt(x, z), z);
  }

  private face(): void {
    this.body.quaternion.setFromAxisAngle(UP, this.yaw);
  }

  /** 腳踏車靠廣場的那一側 */
  private besideBike(): Vector3 {
    const { position, quaternion } = this.bike.root;
    const side = new Vector3(1, 0, 0).applyQuaternion(quaternion).setY(0).normalize();
    if (side.dot(this.area.center.clone().sub(position)) < 0) side.negate();
    return side.multiplyScalar(BIKE_BESIDE).add(position);
  }

  // ---------------------------------------------------------------- 走回去

  private walkBack(dt: number): boolean {
    const route = this.back!;
    const goal = route[0]!;
    const p = this.body.position;
    const left = Math.hypot(goal.x - p.x, goal.z - p.z);
    const step = Math.min(left, PACE * this.rider.eye * dt);
    if (left > 0.05) {
      this.yaw = Math.atan2(goal.x - p.x, goal.z - p.z);
      this.face();
      this.tmp.set(p.x + ((goal.x - p.x) / left) * step, 0, p.z + ((goal.z - p.z) / left) * step);
      this.place(this.tmp.x, this.tmp.z);
    }
    this.rider.stroll(dt, step);
    if (left - step < 0.05) route.shift();
    if (route.length > 0) return false;
    // 到腳踏車旁邊了：跨上去
    this.rider.ride(0, 0, 1);
    this.body.position.copy(this.bike.root.position);
    this.body.quaternion.copy(this.bike.root.quaternion);
    this.bike.takeBack();
    return true;
  }
}
