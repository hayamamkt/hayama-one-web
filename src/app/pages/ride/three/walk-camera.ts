import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';

/**
 * 下車走路時的鏡頭：繞著人轉，視角由玩家拖曳決定，放開就停在那裡，不會自己轉回去。
 * 人往哪走是看鏡頭的方向（PlazaWalk），走路和轉鏡頭各管各的。
 * 後面被地形、牆、樹幹擋住時：先抬高一點看能不能避開，避不開就靠近人；讓開了再慢慢退回去。
 */

/** 拖曳一個像素轉幾弧度、滾輪一格拉近拉遠多少（公尺） */
const DRAG = 0.005;
const WHEEL = 0.6;
/** 上下看的範圍（弧度，正是鏡頭在上面往下看） */
const PITCH_MIN = -0.3;
const PITCH_MAX = 1.2;
/** 一開始的角度和距離、可以拉多近多遠（公尺，照人的身高縮放） */
const PITCH = 0.3;
const DIST = 5.6;
const DIST_MIN = 2;
const DIST_MAX = 9;
/** 被擋住時試著多抬高幾弧度；至少要多看到這麼遠（公尺）才值得抬 */
const LIFTS = [0.12, 0.24, 0.36, 0.48, 0.6];
const LIFT_WORTH = 0.3;
/** 從別的鏡頭接過來要幾秒 */
const BLEND_TIME = 0.6;

/** 從 from 往 to 看，最遠可以放鏡頭的地方（公尺） */
export type Probe = (from: Vector3, to: Vector3) => number;

export class WalkCamera {
  /** 鏡頭看的方向（跟騎士的 yaw 同一種算法：0 是 +z） */
  yaw = 0;
  private pitch = PITCH;
  private want = DIST;
  /** 現在實際多遠、為了避開地形多抬了多少 */
  private dist = DIST;
  private lift = 0;
  private scale = 1;
  /** 正在慢慢轉過去的方向（坐下時繞到人的前面）；玩家一拖就不管它了 */
  private goal: { yaw: number; pitch: number } | null = null;
  private readonly focus = new Vector3();
  private readonly from = new Vector3();
  private readonly fromLook = new Vector3();
  private blend = 0;

  /** 從現在的鏡頭接手，轉到 yaw 的方向。scale 是人的身高跟大人的比例 */
  start(camera: PerspectiveCamera, focus: Vector3, yaw: number, scale: number): void {
    this.scale = scale;
    this.yaw = yaw;
    this.pitch = PITCH;
    this.want = this.dist = DIST * scale;
    this.lift = 0;
    this.goal = null;
    this.resume(camera, focus);
  }

  /** 別的鏡頭演完了（例如許願），從那裡接回來；玩家原本的視角不變 */
  resume(camera: PerspectiveCamera, focus: Vector3): void {
    this.focus.copy(focus);
    this.from.copy(camera.position);
    camera.getWorldDirection(this.fromLook).multiplyScalar(5).add(this.from);
    this.blend = 0;
  }

  /** 拖曳（像素）：往右拖往右看、往下拖往下看 */
  drag(dx: number, dy: number): void {
    this.goal = null;
    this.yaw -= dx * DRAG;
    this.pitch = MathUtils.clamp(this.pitch + dy * DRAG, PITCH_MIN, PITCH_MAX);
  }

  /** 拉近（正）拉遠（負），step 是滾輪幾格 */
  zoom(step: number): void {
    const { scale } = this;
    this.want = MathUtils.clamp(this.want - step * WHEEL, DIST_MIN * scale, DIST_MAX * scale);
  }

  /** 慢慢轉到這個方向（坐下時看得到臉） */
  turnTo(yaw: number, pitch: number, dist: number): void {
    this.goal = { yaw, pitch };
    this.want = dist * this.scale;
  }

  /** 走起來了：距離回到平常，方向留給玩家 */
  release(): void {
    this.goal = null;
    this.want = DIST * this.scale;
  }

  /** 離人多近（公尺）：太近就別畫人，免得看到頭的裡面 */
  get distance(): number {
    return this.blend < 1 ? DIST : this.dist;
  }

  /** 每一格：focus 是要看的地方（人的上半身），probe 問鏡頭最遠能放哪裡 */
  update(dt: number, focus: Vector3, probe: Probe, camera: PerspectiveCamera): void {
    // 左右緊跟著人，上下慢一點（踩到石板、步道接縫時畫面才不會跳）
    const y = MathUtils.damp(this.focus.y, focus.y, 9, dt);
    this.focus.set(focus.x, y, focus.z);
    if (this.goal) {
      const turn = Math.atan2(
        Math.sin(this.goal.yaw - this.yaw),
        Math.cos(this.goal.yaw - this.yaw),
      );
      this.yaw += turn * (1 - Math.exp(-dt * 4));
      this.pitch = MathUtils.damp(this.pitch, this.goal.pitch, 4, dt);
      if (Math.abs(turn) < 0.01) this.goal = null;
    }
    this.lift = MathUtils.damp(this.lift, this.findLift(probe), 5, dt);
    const at = this.place(this.lift, this.want);
    const room = Math.min(this.want, probe(this.focus, at));
    // 靠近要馬上（不能鑽進牆裡），退回去慢慢來
    this.dist = room < this.dist ? room : MathUtils.damp(this.dist, room, 4, dt);
    // 退到一半的位置也要看過，不能剛好停在燈柱上
    this.dist = Math.min(this.dist, probe(this.focus, this.place(this.lift, this.dist)));
    camera.position.copy(this.place(this.lift, this.dist));
    const look = this.focus.clone();
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / BLEND_TIME);
      const k = MathUtils.smootherstep(this.blend, 0, 1);
      camera.position.lerpVectors(this.from, camera.position, k);
      look.lerpVectors(this.fromLook, look, k);
    }
    camera.lookAt(look);
  }

  /** 後面被擋住：抬高多少看得最遠 */
  private findLift(probe: Probe): number {
    const reach = (lift: number) => probe(this.focus, this.place(lift, this.want));
    let best = 0;
    let far = reach(0);
    for (const lift of LIFTS) {
      if (far >= this.want - 0.05) break;
      const r = reach(lift);
      if (r > far + LIFT_WORTH) [best, far] = [lift, r];
    }
    return best;
  }

  private place(lift: number, dist: number): Vector3 {
    const pitch = Math.min(PITCH_MAX, this.pitch + lift);
    const flat = Math.cos(pitch) * dist;
    return new Vector3(
      this.focus.x - Math.sin(this.yaw) * flat,
      this.focus.y + Math.sin(pitch) * dist,
      this.focus.z - Math.cos(this.yaw) * flat,
    );
  }
}
