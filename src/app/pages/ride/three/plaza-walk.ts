import { type Object3D, type Scene, Vector3 } from 'three';
import type { PlazaArea } from '../../../shared/three/dice-fountain';
import type { Bike } from './bike';
import { SIT, SIT_HIP, type Rider } from './rider';

/**
 * 下車逛骰子廣場：腳踏車停在路邊的定點，騎士下車，沿著石板走道走進廣場，在噴水池邊走來走去、許願；
 * 要走了就走回腳踏車、跨上去繼續騎。一路上騎士放在場景裡（世界座標），腳踏車立著腳架在路邊等。
 * 走的範圍：廣場的圓盤（扣掉水池和塔）、通到路邊的走道、停車處旁邊一小圈，
 * 還有島上的步道（過馬路到作品陳列館、繞陳列館一圈，見 build_island.py 的 TRAILS），步道兩旁的草地也踩得到。
 * 往哪走是照鏡頭的方向（view），人自己轉過去面向那邊；碰到邊邊會順著滑過去，不會停住。
 */

/** 走路多快（公尺／秒，照身高縮放）、轉身多快（每秒追上多少） */
const PACE = 1.7;
const TURN = 12;
/** 腳下高度每秒追上多少 */
const STEP_UP = 20;
/** 碰到邊邊時往旁邊偏幾度找得到路就順著走（弧度，兩邊輪流試）；再慢也有原本的幾成 */
const SLIDE = [12, 24, 36, 48, 60, 72, 82].map((d) => (d * Math.PI) / 180);
const SLIDE_MIN = 0.55;
/** 步道兩旁多寬的草地也可以走；廣場邊有花圃，離廣場這麼遠才開始放寬、再走多遠放到最寬 */
const VERGE = 1;
const VERGE_FROM = 1.6;
const VERGE_EASE = 1.5;
/** 草地跟步道的高度最多差多少（再多就是坡或岩壁，不能踩） */
const VERGE_STEP = 0.55;
/** 停車處和腳踏車旁邊可以走的半徑，那裡的地面跟路最多差多高、站在腳踏車旁邊多遠 */
const START_R = 2.6;
const START_STEP = 1;
const BIKE_BESIDE = 0.45;
/** 車子離停車的定點多近可以下車 */
export const PLAZA_NEAR = 4;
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

/** 島上的東西：地面多高、這個高度的人站在這裡會不會碰到牆或樹 */
export interface Surroundings {
  /** 大約 near 那麼高的地方，看得到的地面（泥土、石板、台階）多高；沒有就是 -Infinity */
  ground(x: number, z: number, near: number): number;
  blocked(x: number, z: number, feet: number, radius: number): boolean;
}
const NOWHERE: Surroundings = { ground: (_x, _z, near) => near, blocked: () => false };

/** 離步道中心線最近的地方：超出步道邊緣多少（在步道上是負的）、步道在那裡多高、步道寬的一半 */
export function nearTrail(
  trails: readonly Trail[],
  x: number,
  z: number,
): { over: number; y: number; half: number } | null {
  let best: { over: number; y: number; half: number } | null = null;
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
      const over = Math.hypot(x - ax - dx * k, z - az - dz * k) - half;
      if (!best || over < best.over) best = { over, y: ay + (by - ay) * k, half };
    }
  }
  return best;
}

/** 踩在步道上嗎：回傳那裡的地面高度，不在步道上是 null */
export function trailAt(trails: readonly Trail[], x: number, z: number): number | null {
  const near = nearTrail(trails, x, z);
  return near && near.over <= 0 ? near.y : null;
}

export class PlazaWalk {
  /** 要往哪走（畫面上的方向）：x 往右、y 往前，長度最多 1，搖桿推一半就走慢一點 */
  input = { x: 0, y: 0 };
  /** 鏡頭看的方向：input 照這個換算成世界上的方向 */
  view: number;
  /** 人面向哪裡 */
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
    private readonly land: Surroundings,
  ) {
    this.body = rider.root;
    const to = area.center.clone().sub(bike.root.position);
    this.yaw = this.view = Math.atan2(to.x, to.z);
  }

  /** 騎士下車。沒有騎士（還在換裝）就是 null */
  static start(
    bike: Bike,
    scene: Scene,
    area: PlazaArea,
    benches: readonly Bench[] = [],
    trails: readonly Trail[] = [],
    blocks: readonly Bench[] = [],
    land: Surroundings = NOWHERE,
  ): PlazaWalk | null {
    const rider = bike.lend();
    if (!rider) return null;
    const walk = new PlazaWalk(rider, bike, area, benches, trails, blocks, land);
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
    this.input = { x: 0, y: 0 };
    this.seat = null;
    const spot = this.besideBike();
    this.place(spot.x, spot.z);
    this.back = [spot];
  }

  /** 馬上回到車上（走到車旁邊了，或要換頁） */
  abort(): void {
    this.body.visible = true;
    this.rider.ride(0, 0, 1);
    this.body.position.copy(this.bike.root.position);
    this.body.quaternion.copy(this.bike.root.quaternion);
    this.bike.takeBack();
  }

  /** 每一格叫一次；回到腳踏車上了就回傳 true */
  update(dt: number): boolean {
    if (this.back) return this.walkBack(dt);
    if (this.seat) return this.sitUpdate(dt);
    const { x, y } = this.input;
    const from = this.body.position.y;
    const push = Math.min(1, Math.hypot(x, y));
    let walked = 0;
    if (push > 0) {
      // 畫面的右邊是 view 往右轉 90 度（yaw 變小）
      const want = this.view - Math.atan2(x, y);
      const went = this.advance(want, push * PACE * this.rider.eye * dt);
      walked = went?.step ?? 0;
      const turn = (went?.yaw ?? want) - this.yaw;
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * TURN));
    }
    // 步道接廣場有一小階：慢慢踩上去，不要一格就跳上去
    const { position } = this.body;
    position.y = from + (position.y - from) * (1 - Math.exp(-dt * STEP_UP));
    this.rider.stroll(dt, walked);
    this.face();
    return false;
  }

  /** 往 yaw 走 step 公尺；前面不能走就偏一點順著邊邊滑過去。正面撞上去才會停（回傳 null） */
  private advance(yaw: number, step: number): { yaw: number; step: number } | null {
    const p = this.body.position;
    const loose = !this.valid(p.x, p.z);
    const go = (turn: number, far: number) => {
      const x = p.x + Math.sin(yaw + turn) * far;
      const z = p.z + Math.cos(yaw + turn) * far;
      if (!this.valid(x, z, loose)) return null;
      this.place(x, z);
      return { yaw: yaw + turn, step: far };
    };
    const straight = go(0, step);
    if (straight) return straight;
    for (const turn of SLIDE) {
      const far = step * Math.max(SLIDE_MIN, Math.cos(turn));
      const slid = go(turn, far) ?? go(-turn, far);
      if (slid) return slid;
    }
    // 站在不能站的地方，四周也都不能站：往停車的定點走，總會走得出來
    return loose ? this.escape(step) : null;
  }

  private escape(step: number): { yaw: number; step: number } {
    const p = this.body.position;
    const { stop } = this.area;
    const yaw = Math.atan2(stop.x - p.x, stop.z - p.z);
    this.place(p.x + Math.sin(yaw) * step, p.z + Math.cos(yaw) * step);
    return { yaw, step };
  }

  // ---------------------------------------------------------------- 範圍

  /** 步道兩旁多寬可以走：廣場邊的花圃不放寬；石板走道兩邊有鑲邊，也不放寬 */
  private verge(x: number, z: number, half: number): number {
    const { center, radius, halfWidth } = this.area;
    if (half >= halfWidth) return 0;
    const out = Math.hypot(x - center.x, z - center.z) - radius - VERGE_FROM;
    return VERGE * Math.max(0, Math.min(1, out / VERGE_EASE));
  }

  /** 踩在步道或旁邊的草地上嗎：回傳腳下多高，不能站是 null */
  private onTrail(x: number, z: number): number | null {
    const near = nearTrail(this.trails, x, z);
    if (!near) return null;
    if (near.over <= 0) return this.floor(x, z, near.y);
    if (near.over > this.verge(x, z, near.half)) return null;
    const ground = this.land.ground(x, z, near.y);
    return Math.abs(ground - near.y) < VERGE_STEP ? ground : null;
  }

  /** 看得到的地面多高：石板會跟著路口斜一邊，中心線的高度不準。量不到就用 near */
  private floor(x: number, z: number, near: number): number {
    const y = this.land.ground(x, z, near);
    return y === -Infinity ? near : y;
  }

  /**
   * 車子不一定剛好停在定點上，離幾公尺也能下車：人在車子旁邊站得住，才走得到定點去。
   * 回傳腳下多高，離定點和車子都太遠是 null
   */
  private byBike(x: number, z: number): number | null {
    const from = [this.area.stop, this.bike.root.position].find(
      (p) => Math.hypot(x - p.x, z - p.z) < START_R,
    );
    if (!from) return null;
    const ground = this.land.ground(x, z, from.y);
    return Math.abs(ground - from.y) < START_STEP ? ground : null;
  }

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
    const here = this.onTrail(x, z) ?? this.byBike(x, z);
    if (here !== null) return loose || !this.land.blocked(x, z, here, BODY);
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
    this.input = { x: 0, y: 0 };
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
      if (this.input.x !== 0 || this.input.y !== 0) this.standUp();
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
    if (Math.hypot(x - center.x, z - center.z) <= radius) return surfaceY;
    const trail = this.onTrail(x, z);
    if (trail !== null) return trail;
    const beside = this.byBike(x, z);
    if (beside !== null) return beside;
    const dx = stop.x - mouth.x;
    const dz = stop.z - mouth.z;
    const k = Math.max(
      0,
      Math.min(1, ((x - mouth.x) * dx + (z - mouth.z) * dz) / (dx * dx + dz * dz || 1)),
    );
    return this.floor(x, z, surfaceY + (stop.y - surfaceY) * k);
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
    this.abort(); // 到腳踏車旁邊了：跨上去
    return true;
  }
}
