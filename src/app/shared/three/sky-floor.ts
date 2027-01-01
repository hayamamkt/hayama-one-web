import { Box3, InstancedMesh, MathUtils, Matrix4, type Object3D, Vector3 } from 'three';

/** 離地面、樹頂、屋頂至少多高；海面上至少多高（公尺） */
const OVER_LAND = 3;
const OVER_TREE = 1;
const OVER_ROOF = 2.5;
const OVER_SEA = 2.5;
/** 離建築多遠就開始往上讓 */
const ROOF_EASE = 9;
/** 看有沒有被擋住：每隔多遠量一次 */
const STEP = 1.5;

/**
 * 天上的鏡頭最低能飛多低：地面、樹、建築的高度圖。跟著龍飛的鏡頭用它閃開山和房子，
 * 也用它看「從這裡看得到那裡嗎」。都是查表，不打射線，每一格問幾十次也很便宜
 */
export class SkyFloor {
  constructor(
    /** 地面的高度；海上是負的或 -Infinity */
    private readonly ground: (x: number, z: number) => number,
    /** 樹頂的高度；沒有樹是 -Infinity。鏡頭要飛在樹上面，但樹不算擋住視線 */
    private readonly canopy: (x: number, z: number) => number,
    /** 建築的外框 */
    private readonly roofs: readonly Box3[],
  ) {}

  /** 這個位置最低能飛多低。附近幾公尺一起看，才不會在崖邊突然跳一階 */
  at(x: number, z: number): number {
    let y = OVER_SEA;
    for (let dx = -3; dx <= 3; dx += 3)
      for (let dz = -3; dz <= 3; dz += 3)
        y = Math.max(
          y,
          this.ground(x + dx, z + dz) + OVER_LAND,
          this.canopy(x + dx, z + dz) + OVER_TREE,
        );
    for (const b of this.roofs) {
      const top = b.max.y + OVER_ROOF;
      if (top <= y) continue;
      const w = 1 - MathUtils.smoothstep(gap(b, x, z), 1.5, ROOF_EASE);
      if (w > 0) y = Math.max(y, MathUtils.lerp(OVER_SEA, top, w));
    }
    return y;
  }

  /** 從 eye 看 target，中間有沒有山或建築擋著（離 target 不到 near 公尺的不算，牠自己就站在塔上） */
  hides(eye: Vector3, target: Vector3, near: number): boolean {
    const dir = target.clone().sub(eye);
    const reach = dir.length() - near;
    dir.normalize();
    const p = new Vector3();
    for (let d = STEP; d < reach; d += STEP) {
      p.copy(eye).addScaledVector(dir, d);
      if (this.ground(p.x, p.z) > p.y + 0.5) return true;
      if (this.roofs.some((b) => b.containsPoint(p))) return true;
    }
    return false;
  }

  /**
   * 鏡頭在 from、看著 target：中間的地面、屋頂比視線高的話，鏡頭要抬高多少才看得過去
   */
  lift(from: Vector3, target: Vector3): number {
    let up = Math.max(0, this.at(from.x, from.z) - from.y);
    for (let f = 0.2; f < 0.95; f += 0.05) {
      const x = MathUtils.lerp(target.x, from.x, f);
      const z = MathUtils.lerp(target.z, from.z, f);
      let low = this.ground(x, z) + 1;
      for (const b of this.roofs) if (gap(b, x, z) < 1) low = Math.max(low, b.max.y + 0.5);
      const y = MathUtils.lerp(target.y, from.y, f);
      up = Math.max(up, (low - y) / f);
    }
    return Math.min(up, 60);
  }
}

/** 水平面上離這個框多遠（在裡面是 0） */
function gap(b: Box3, x: number, z: number): number {
  return Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z));
}

/** 每一棵樹的外框（植物檔是 GPU instancing）：樹頂要算進高度圖 */
export function eachTree(plants: Object3D, visit: (box: Box3) => void): void {
  const m = new Matrix4();
  const box = new Box3();
  plants.updateWorldMatrix(false, true);
  plants.traverse((obj) => {
    if (!(obj instanceof InstancedMesh)) return;
    if (!/Tree|Palm/.test((obj.material as { name?: string }).name ?? '')) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      box.copy(obj.geometry.boundingBox!).applyMatrix4(m.premultiply(obj.matrixWorld));
      if (box.max.y - box.min.y > 1.5) visit(box); // 清掉的樹縮成 0
    }
  });
}
