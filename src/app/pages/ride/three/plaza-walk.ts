import { type Object3D, type Scene, Vector3 } from 'three';
import type { PlazaArea } from '../../../shared/three/dice-fountain';
import type { Bike } from './bike';
import { SIT, SIT_HIP, type Rider } from './rider';

/**
 * 下車逛骰子廣場：腳踏車停在路邊的定點，騎士下車，沿著石板走道走進廣場，在噴水池邊走來走去、許願；
 * 要走了就走回腳踏車、跨上去繼續騎。一路上騎士放在場景裡（世界座標），腳踏車立著腳架在路邊等。
 * 走的範圍：廣場的圓盤（扣掉水池和塔）、通到路邊的走道、停車處旁邊一小圈，
 * 還有島上的步道（過馬路到作品陳列館、繞陳列館一圈，見 build_island.py 的 TRAILS）。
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
/** 島上的步道：中心線（y 是地面高度）、寬的一半 */
export interface Trail {
  half: number;
  pts: [x: number, y: number, z: number][];
}
/** 人的身體多寬（離長椅、水池要留的距離）、離多近可以坐下 */
const BODY = 0.35;
const SIT_REACH = 0.9;

/** 踩在步道上嗎：回傳那裡的地面高度，不在步道上是 null */
export function trailAt(trails: readonly Trail[], x: number, z: number): number | null {
  let best = Infinity;
  let y: number | null = null;
  for (const { half, pts } of trails) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay, az] = pts[i - 1]!;
      const [bx, by, bz] = pts[i]!;
      const dx = bx - ax;
      const dz = bz - az;
      const k = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
      );
      const d = Math.hypot(x - ax - dx * k, z - az - dz * k);
      if (d <= half && d < best) {
        best = d;
        y = ay + (by - ay) * k;
      }
    }
  }
  return y;
}

export class PlazaWalk {
  /** 方向輸入：forward 前進（1）後退（-1）、turn 轉向（1 往左、-1 往右） */
  input = { forward: 0, turn: 0 };
  yaw: number;
  private readonly body: Object3D;
  private back: Vector3[] | null = null;
  /** 坐在哪張長椅上（沒坐就是 null）、坐下前站的地方 */
  private seat: Bench | null = null;
  /** 坐的地方（臀部）、面向水池的單位方向；現在播到哪一段、播了幾秒 */
  private sitSpot = new Vector3();
  private sitFace = new Vector3();
  private phase: 'down' | 'idle' | 'up' = 'idle';
  private phaseT = 0;
  private readonly tmp = new Vector3();

  private constructor(
    private readonly rider: Rider,
    private readonly bike: Bike,
    private readonly area: PlazaArea,
    private readonly benches: readonly Bench[],
    private readonly trails: readonly Trail[],
    private readonly blocks: readonly Bench[],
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
    trails: readonly Trail[] = [],
    blocks: readonly Bench[] = [],
  ): PlazaWalk | null {
    const rider = bike.lend();
    if (!rider) return null;
    const walk = new PlazaWalk(rider, bike, area, benches, trails, blocks);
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
    if (this.seat) return this.sitUpdate(dt);
    const { forward, turn } = this.input;
    this.yaw += turn * TURN * dt;
    const step = forward * PACE * this.rider.eye * dt;
    if (step !== 0) {
      const p = this.body.position;
      const nx = p.x + Math.sin(this.yaw) * step;
      const nz = p.z + Math.cos(this.yaw) * step;
      const loose = !this.valid(p.x, p.z);
      if (this.valid(nx, nz, loose)) this.place(nx, nz);
      else if (this.valid(nx, p.z, loose)) this.place(nx, p.z);
      else if (this.valid(p.x, nz, loose)) this.place(p.x, nz);
    }
    this.rider.stroll(dt, Math.abs(step));
    this.face();
    return false;
  }

  // ---------------------------------------------------------------- 範圍

  /** loose：人已經卡在不能站的地方（例如起身後貼著池邊）時放寬，才走得出來 */
  private valid(x: number, z: number, loose = false): boolean {
    const { center, radius, keepOut, mouth, stop, halfWidth } = this.area;
    const d = Math.hypot(x - center.x, z - center.z);
    if (d < (loose ? keepOut - 0.5 : keepOut)) return false;
    const margin = loose ? 0.03 : BODY;
    const hit = (b: Bench) => this.inBench(b, x, z, margin);
    if (this.benches.some(hit) || this.blocks.some(hit)) return false;
    if (d <= radius - 0.3) return true;
    if (Math.hypot(x - stop.x, z - stop.z) < START_R) return true;
    if (trailAt(this.trails, x, z) !== null) return true;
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

  /** 坐著（待機中，可以按起身）；正在坐下或起身的那一段不算 */
  get sitting(): boolean {
    return this.seat !== null && this.phase === 'idle';
  }

  /** 正在坐下或起身（按鈕先停用） */
  get seatMoving(): boolean {
    return this.seat !== null && this.phase !== 'idle';
  }

  /** 坐下：坐在椅面靠外側（離外側前緣 edge），背對水池、面向廣場外面；從站的地方往後坐 */
  sit(): void {
    const b = this.benchNear;
    if (!b) return;
    this.input = { forward: 0, turn: 0 };
    this.seat = b;
    const c = this.area.center;
    // 椅子長邊的法線，指向外側（離開水池的那一邊）
    let nx = -b.az;
    let nz = b.ax;
    if ((c.x - b.x) * nx + (c.z - b.z) * nz > 0) {
      nx = -nx;
      nz = -nz;
    }
    const k = this.body.scale.y;
    const edge = SIT[this.rider.model].edge * k;
    this.sitFace.set(nx, 0, nz);
    this.sitSpot.set(b.x + nx * (b.hw - edge), b.seatY - SIT_HIP * k, b.z + nz * (b.hw - edge));
    this.yaw = Math.atan2(nx, nz);
    this.face();
    this.phase = 'down';
    this.phaseT = 0;
    this.sitUpdate(0);
  }

  /** 起身：播起身的動作，站回椅子前面 */
  standUp(): void {
    if (!this.seat || this.phase !== 'idle') return;
    this.phase = 'up';
    this.phaseT = 0;
  }

  /** 坐下／坐著／起身，每一格 */
  private sitUpdate(dt: number): boolean {
    const r = this.rider;
    this.phaseT += dt;
    if (this.phase === 'idle') {
      r.sit('SitIdle', this.phaseT);
      if (this.input.forward !== 0) this.standUp();
      this.putSeated(0);
      return false;
    }
    const clip = this.phase === 'down' ? 'SitDown' : 'StandUp';
    const length = r.sitLength(clip);
    const t = Math.min(this.phaseT / length, 1);
    r.sit(clip, this.phaseT);
    this.putSeated(r.sitAhead(clip, t) * this.body.scale.y);
    if (t >= 1) {
      if (this.phase === 'down') {
        this.phase = 'idle';
        this.phaseT = 0;
      } else {
        // 站在椅子前面（動作結束的地方）
        const x = this.sitSpot.x + this.sitFace.x * SIT[r.model].slide * this.body.scale.y;
        const z = this.sitSpot.z + this.sitFace.z * SIT[r.model].slide * this.body.scale.y;
        this.seat = null;
        this.place(x, z);
        r.stroll(0, 0);
      }
    }
    return false;
  }

  /** 人放在「坐的地方」前面 ahead 公尺。越坐下，臀部越對準椅面，腳一直踩在地上 */
  private putSeated(ahead: number): void {
    const k = this.body.scale.y;
    const down = 1 - ahead / (SIT[this.rider.model].slide * k);
    /** 身高調過的人，臀部對準椅面時原點會比地面高或低這麼多 */
    const off = SIT_HIP * (1 - k) * down;
    this.body.position.set(
      this.sitSpot.x + this.sitFace.x * ahead,
      this.sitSpot.y - SIT_HIP * (1 - k) + off,
      this.sitSpot.z + this.sitFace.z * ahead,
    );
    if (this.rider.model !== 'kid') this.rider.liftFeet(-off); // 小孩坐著腳本來就懸空
  }

  /** 腳下的高度：廣場是鋪面，步道照地面，走道一路緩緩接到路邊 */
  private groundAt(x: number, z: number): number {
    const { center, radius, mouth, stop, surfaceY } = this.area;
    if (Math.hypot(x - center.x, z - center.z) <= radius - 0.2) return surfaceY;
    const trail = trailAt(this.trails, x, z);
    if (trail !== null) return trail;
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
