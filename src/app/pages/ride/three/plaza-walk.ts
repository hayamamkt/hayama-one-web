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
/** 繞著池走的圈（半徑）：從廣場回走道時沿這圈繞，不會穿過水池 */
const RING_R = 7.4;
/** 離池邊多近算「在池邊」，可以許願 */
export const POOL_REACH = 6.6;

const UP = new Vector3(0, 1, 0);

export class PlazaWalk {
  /** 方向輸入：forward 前進（1）後退（-1）、turn 轉向（1 往左、-1 往右） */
  input = { forward: 0, turn: 0 };
  yaw: number;
  private readonly body: Object3D;
  private back: Vector3[] | null = null;
  private readonly tmp = new Vector3();

  private constructor(
    private readonly rider: Rider,
    private readonly bike: Bike,
    private readonly area: PlazaArea,
  ) {
    this.body = rider.root;
    const to = area.center.clone().sub(bike.root.position);
    this.yaw = Math.atan2(to.x, to.z);
  }

  /** 騎士下車。沒有騎士（還在換裝）就是 null */
  static start(bike: Bike, scene: Scene, area: PlazaArea): PlazaWalk | null {
    const rider = bike.lend();
    if (!rider) return null;
    const walk = new PlazaWalk(rider, bike, area);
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

  /** 要走了：走回腳踏車 */
  leave(): void {
    if (this.back) return;
    this.input = { forward: 0, turn: 0 };
    const { center, mouth, stop } = this.area;
    const p = this.body.position;
    const route: Vector3[] = [];
    if (Math.hypot(p.x - center.x, p.z - center.z) < this.area.radius - 0.2) {
      // 還在廣場裡：沿著繞池的圈走到走道口，才不會穿過水池
      const from = Math.atan2(p.z - center.z, p.x - center.x);
      const to = Math.atan2(mouth.z - center.z, mouth.x - center.x);
      let diff = to - from;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const steps = Math.max(1, Math.ceil(Math.abs(diff) / 0.5));
      route.push(this.ring(from));
      for (let i = 1; i <= steps; i++) route.push(this.ring(from + (diff * i) / steps));
    }
    route.push(mouth.clone(), stop.clone(), this.besideBike());
    this.back = route;
  }

  /** 每一格叫一次；回到腳踏車上了就回傳 true */
  update(dt: number): boolean {
    if (this.back) return this.walkBack(dt);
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

  private ring(angle: number): Vector3 {
    const { center, surfaceY } = this.area;
    return new Vector3(
      center.x + Math.cos(angle) * RING_R,
      surfaceY,
      center.z + Math.sin(angle) * RING_R,
    );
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
