import { Box3, MathUtils, type Object3D } from 'three';
import { lerpAngle } from './angle';

/**
 * 在島上空兜圈子的海鷗。白天在高山前面這一側盤旋，遇到高的房子會先爬升、飛過去再降回來；
 * 晚上飛回碼頭，一隻一隻停在木樁上休息，天亮再起飛。
 *
 * 模型：mob_gull 的頭朝 -Z，左右翅膀 mob_gull_wing_l / _r 的原點在肩膀。
 */
type XZ = [number, number];

/** 會擋路的東西：xz 平面上的框，加上頂端多高 */
interface Obstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  top: number;
}

interface Gull {
  root: Object3D;
  /** 左、右翅膀 */
  wings: Object3D[];
  /** 繞的圈：東西、南北半徑，高度 */
  rx: number;
  rz: number;
  y: number;
  speed: number;
  phase: number;
  /** 晚上停在哪根木樁上：[x, y, z, 面向] */
  perch: [number, number, number, number];
}

/**
 * 碼頭末端的木樁，相對碼頭末端（data.dock）的位置。
 * 對應 build_dock：末端那排樁在 x ± 1.2，往岸上 1.3 還有一排（左邊那根旁邊是燈柱，不停）。
 * 樁頭大約在 y = 0.73，海鷗的身體中心再高一點
 */
const PERCHES: [number, number, number][] = [
  [-1.2, 0, 2.6],
  [1.2, 0, 3.4],
  [1.2, -1.3, 2.9],
];
const PERCH_Y = 0.85;
/** 飛過房子時離屋頂多高 */
const CLEARANCE = 1.4;
/** 離房子多遠就開始爬升：夠遠，才是慢慢飛高，不是原地往上跳 */
const CLIMB_FROM = 14;
/** 從天上飛回碼頭（或起飛）要幾秒 */
const LAND_TIME = 6;
/**
 * 三個圈的中心和大小（公尺），一圈套一圈。只在島的南半邊：北邊是高山（最高近 50 公尺），
 * 外圈和更高的地方是奧古斯都的路線（SigirollTower 的 LOOP）。改島或改龍的路線時要一起看
 */
const LOOPS = { x: 4, z: 19, rx: [28, 38, 48], rz: [18, 24, 30], y: [20.5, 20, 20] };
/** 停著的時候翅膀收起來：往後轉貼著身體、尖端往下垂一點、看起來短一截 */
const FOLD = { turn: Math.PI / 2, droop: 0.15, length: 0.55 };

export class Gulls {
  private readonly gulls: Gull[];
  private readonly obstacles: Obstacle[];
  private night = false;
  /** 0 在天上飛 → 1 停在木樁上 */
  private rest = 0;
  /** 關掉動畫時上一次擺的姿勢（晚上或白天），用來判斷要不要重畫 */
  private shown: boolean | null = null;

  /**
   * @param model 島模型裡的 mob_gull（會複製成三隻）
   * @param dock 碼頭末端
   * @param blockers 會擋路的物件（房子、大樹），已經放進場景裡
   */
  constructor(model: Object3D, dock: XZ, blockers: Object3D[]) {
    this.obstacles = blockers.map((obj) => {
      const box = new Box3().setFromObject(obj);
      return { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z, top: box.max.y };
    });
    this.gulls = [model, model.clone(), model.clone()].map((root, i) => {
      const [dx, dz, yaw] = PERCHES[i];
      return {
        root,
        wings: ['l', 'r']
          .map((s) => root.getObjectByName(`mob_gull_wing_${s}`))
          .filter((w): w is Object3D => !!w),
        rx: LOOPS.rx[i],
        rz: LOOPS.rz[i],
        y: LOOPS.y[i],
        speed: 0.22 - i * 0.04,
        phase: i * 2.1,
        perch: [dock[0] + dx, PERCH_Y, dock[1] + dz, yaw],
      };
    });
  }

  get roots(): Object3D[] {
    return this.gulls.map((g) => g.root);
  }

  /** instant：不用飛過去，直接就位（剛載入時用） */
  setNight(night: boolean, instant = false): void {
    this.night = night;
    if (instant) this.rest = night ? 1 : 0;
  }

  /** 每一格呼叫。回傳 true 表示外觀變了、需要重畫（給關掉動畫時用） */
  update(t: number, dt: number, animate: boolean): boolean {
    if (!animate) {
      // 不動：白天停在繞圈的起點，晚上停在木樁上
      if (this.shown === this.night) return false;
      this.shown = this.night;
      this.rest = this.night ? 1 : 0;
      this.pose(0);
      return true;
    }
    this.shown = null;
    this.rest = MathUtils.clamp(this.rest + (this.night ? dt : -dt) / LAND_TIME, 0, 1);
    this.pose(t);
    return false;
  }

  private pose(t: number): void {
    const k = MathUtils.smootherstep(this.rest, 0, 1);
    // 先飛到碼頭上空才降下來（起飛反過來），不會貼著樹梢橫越整座島
    const over = MathUtils.smootherstep(this.rest, 0, 0.75);
    const down = MathUtils.smootherstep(this.rest, 0.45, 1);
    const landing = Math.sin(Math.PI * this.rest); // 起降途中拍得最用力
    for (const g of this.gulls) {
      const a = t * g.speed + g.phase;
      // 拍幾下、滑翔一陣：翅膀繞著肩膀上下拍，身體跟著微微起伏
      const glide = Math.max(0, Math.sin(t * 0.5 + g.phase)) * (1 - landing);
      const flap = Math.sin(t * 7 + g.phase) * (1 - glide);
      const fly = {
        x: LOOPS.x + Math.cos(a) * g.rx,
        y: g.y + Math.sin(t * 0.8 + g.phase) * 0.6 - flap * 0.05,
        z: LOOPS.z + Math.sin(a) * g.rz,
        yaw: Math.atan2(g.rx * Math.sin(a), -g.rz * Math.cos(a)),
      };
      const [px, py, pz, pyaw] = g.perch;
      // 停著的時候偶爾左右張望
      const look = pyaw + Math.sin(t * 0.3 + g.phase * 3) * 0.35;

      const x = MathUtils.lerp(fly.x, px, over);
      const z = MathUtils.lerp(fly.z, pz, over);
      g.root.position.set(x, this.clear(x, z, MathUtils.lerp(fly.y, py, down)), z);
      g.root.rotation.y = lerpAngle(fly.yaw, look, k);
      g.root.rotation.z = -0.25 * (1 - k); // 繞圈時往內側傾
      g.wings.forEach((w, i) => {
        const side = i ? 1 : -1;
        w.rotation.z = side * MathUtils.lerp(0.12 + flap * 0.6, -FOLD.droop, k);
        w.rotation.y = -side * FOLD.turn * k;
        w.scale.x = MathUtils.lerp(1, FOLD.length, k);
      });
    }
  }

  /** 這個位置的高度至少要多高才不會撞到東西：離房子越近越往上抬，越過屋頂 */
  private clear(x: number, z: number, y: number): number {
    for (const o of this.obstacles) {
      const d = Math.hypot(
        Math.max(o.minX - x, 0, x - o.maxX),
        Math.max(o.minZ - z, 0, z - o.maxZ),
      );
      const w = 1 - MathUtils.smoothstep(d, 0, CLIMB_FROM);
      y = Math.max(y, MathUtils.lerp(y, o.top + CLEARANCE, w));
    }
    return y;
  }
}
