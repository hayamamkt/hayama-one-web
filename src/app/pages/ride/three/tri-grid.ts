import { BackSide, DoubleSide, type Material, type Mesh, Vector3 } from 'three';

/**
 * 三角形照 1 公尺一格分好的「實心東西」：地形一份、建築一份。
 * three 的射線每次都要把模型的三角形整個掃過一遍（陳列館旁邊一次要好幾毫秒，每一格畫面還要打好幾條），
 * 分好格子之後只看經過的那幾格，鏡頭和走路才能每一格都認真檢查，不會讓畫面頓一下。
 * 東西放進來之後就當作不會動。
 */
const CELL = 1;
const HALF = 2048;
const SPAN = HALF * 2;
/** 每個三角形：三個頂點（世界座標）共 9 個數字 */
const STRIDE = 9;

/** 一個模型的三角形；both 是兩面都算（材質是雙面的） */
interface Batch {
  v: Float32Array;
  both: boolean;
}

const cellOf = (v: number) => Math.floor(v / CELL);
const keyOf = (ix: number, iz: number) => (ix + HALF) * SPAN + iz + HALF;

export class TriGrid {
  private readonly batches: Batch[] = [];
  /** 格子 → [第幾個模型、第幾個三角形, …] */
  private readonly cells = new Map<number, number[]>();

  /** keep：只留碰得到這個範圍（x0～x1、z0～z1）的三角形；沒給就全部留 */
  constructor(
    private readonly keep?: (x0: number, x1: number, z0: number, z1: number) => boolean,
  ) {}

  add(mesh: Mesh): void {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes } = mesh.geometry;
    const pos = attributes['position']!;
    const count = Math.floor((index ? index.count : pos.count) / 3);
    const side = (mesh.material as Material).side;
    const both = side === DoubleSide;
    // 鏡像過的模型、只畫背面的材質：三個點倒過來，正面才對
    const flip = mesh.matrixWorld.determinant() < 0 !== (side === BackSide);
    const v = new Float32Array(count * STRIDE);
    const p = new Vector3();
    const id = this.batches.length;
    let kept = 0;
    for (let t = 0; t < count; t++) {
      for (let c = 0; c < 3; c++) {
        const i = t * 3 + (flip ? 2 - c : c);
        p.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
        p.toArray(v, kept * STRIDE + c * 3);
      }
      if (this.file(id, kept, v, kept * STRIDE)) kept++;
    }
    if (kept) this.batches.push({ v: kept < count ? v.slice(0, kept * STRIDE) : v, both });
  }

  /** 登記到碰得到的格子裡；不用留的回傳 false */
  private file(batch: number, t: number, v: Float32Array, o: number): boolean {
    const [left, right] = [
      Math.min(v[o]!, v[o + 3]!, v[o + 6]!),
      Math.max(v[o]!, v[o + 3]!, v[o + 6]!),
    ];
    const [back, front] = [
      Math.min(v[o + 2]!, v[o + 5]!, v[o + 8]!),
      Math.max(v[o + 2]!, v[o + 5]!, v[o + 8]!),
    ];
    if (this.keep && !this.keep(left, right, back, front)) return false;
    const [x0, x1, z0, z1] = [cellOf(left), cellOf(right), cellOf(back), cellOf(front)];
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = keyOf(ix, iz);
        const list = this.cells.get(key);
        if (list) list.push(batch, t);
        else this.cells.set(key, [batch, t]);
      }
    }
    return true;
  }

  /** 從 origin 往 dir（單位向量）看，far 公尺以內第一個碰到的東西多遠；沒碰到就是 far */
  ray(origin: Vector3, dir: Vector3, far: number): number {
    let ix = cellOf(origin.x);
    let iz = cellOf(origin.z);
    const sx = dir.x > 0 ? 1 : -1;
    const sz = dir.z > 0 ? 1 : -1;
    // 走到下一條格線還要多遠、每跨一格多遠
    const edge = (o: number, i: number, d: number) =>
      d === 0 ? Infinity : ((i + (d > 0 ? 1 : 0)) * CELL - o) / d;
    let tx = edge(origin.x, ix, dir.x);
    let tz = edge(origin.z, iz, dir.z);
    const stepX = CELL / Math.abs(dir.x);
    const stepZ = CELL / Math.abs(dir.z);
    let best = far;
    for (let at = 0; at <= best;) {
      const list = this.cells.get(keyOf(ix, iz));
      if (list)
        for (let i = 0; i < list.length; i += 2) {
          const { v, both } = this.batches[list[i]!]!;
          best = Math.min(best, hit(v, list[i + 1]! * STRIDE, both, origin, dir));
        }
      at = Math.min(tx, tz);
      if (tx < tz) {
        ix += sx;
        tx += stepX;
      } else {
        iz += sz;
        tz += stepZ;
      }
    }
    return best;
  }

  /** (x, z) 這裡最高的表面多高；什麼都沒有就是 -Infinity */
  heightAt(x: number, z: number): number {
    let top = -Infinity;
    const list = this.cells.get(keyOf(cellOf(x), cellOf(z)));
    if (!list) return top;
    for (let i = 0; i < list.length; i += 2)
      top = Math.max(top, above(this.batches[list[i]!]!.v, list[i + 1]! * STRIDE, x, z));
    return top;
  }

  /** (x, z) 方圓 r 公尺裡，高度 low 到 high 之間有沒有東西 */
  near(x: number, z: number, low: number, high: number, r: number): boolean {
    for (let ix = cellOf(x - r); ix <= cellOf(x + r); ix++)
      for (let iz = cellOf(z - r); iz <= cellOf(z + r); iz++) {
        const list = this.cells.get(keyOf(ix, iz));
        if (!list) continue;
        for (let i = 0; i < list.length; i += 2)
          if (touches(this.batches[list[i]!]!.v, list[i + 1]! * STRIDE, x, z, low, high, r))
            return true;
      }
    return false;
  }
}

/** 射線碰到三角形的距離（Möller–Trumbore）；沒碰到是 Infinity */
function hit(v: Float32Array, o: number, both: boolean, from: Vector3, d: Vector3): number {
  const ax = v[o]!;
  const ay = v[o + 1]!;
  const az = v[o + 2]!;
  const e1x = v[o + 3]! - ax;
  const e1y = v[o + 4]! - ay;
  const e1z = v[o + 5]! - az;
  const e2x = v[o + 6]! - ax;
  const e2y = v[o + 7]! - ay;
  const e2z = v[o + 8]! - az;
  const px = d.y * e2z - d.z * e2y;
  const py = d.z * e2x - d.x * e2z;
  const pz = d.x * e2y - d.y * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (both ? Math.abs(det) < 1e-10 : det < 1e-10) return Infinity;
  const tx = from.x - ax;
  const ty = from.y - ay;
  const tz = from.z - az;
  const u = (tx * px + ty * py + tz * pz) / det;
  if (u < 0 || u > 1) return Infinity;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const w = (d.x * qx + d.y * qy + d.z * qz) / det;
  if (w < 0 || u + w > 1) return Infinity;
  const t = (e2x * qx + e2y * qy + e2z * qz) / det;
  return t > 0 ? t : Infinity;
}

/** 三角形在 (x, z) 的高度；不在三角形正上方就是 -Infinity */
function above(v: Float32Array, o: number, x: number, z: number): number {
  const ax = v[o]! - x;
  const az = v[o + 2]! - z;
  const bx = v[o + 3]! - x;
  const bz = v[o + 5]! - z;
  const cx = v[o + 6]! - x;
  const cz = v[o + 8]! - z;
  const a = bx * cz - bz * cx;
  const b = cx * az - cz * ax;
  const c = ax * bz - az * bx;
  if ((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)) return -Infinity;
  const sum = a + b + c;
  if (Math.abs(sum) < 1e-10) return -Infinity;
  return (a * v[o + 1]! + b * v[o + 4]! + c * v[o + 7]!) / sum;
}

/** 三角形在高度 low～high 之間的那一段，離 (x, z) 有沒有近到 r 以內 */
function touches(
  v: Float32Array,
  o: number,
  x: number,
  z: number,
  low: number,
  high: number,
  r: number,
): boolean {
  let poly: [number, number, number][] = [
    [v[o]! - x, v[o + 1]!, v[o + 2]! - z],
    [v[o + 3]! - x, v[o + 4]!, v[o + 5]! - z],
    [v[o + 6]! - x, v[o + 7]!, v[o + 8]! - z],
  ];
  poly = cut(cut(poly, low, 1), high, -1);
  let left = false;
  let right = false;
  for (let i = 0; i < poly.length; i++) {
    const [ax, , az] = poly[i]!;
    const [bx, , bz] = poly[(i + 1) % poly.length]!;
    const dx = bx - ax;
    const dz = bz - az;
    const k = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(ax + dx * k, az + dz * k) < r) return true;
    const turn = ax * dz - az * dx;
    if (turn > 0) left = true;
    if (turn < 0) right = true;
  }
  return left !== right; // 站在多邊形裡面
}

/** 只留高度 y 以上（sign 1）或以下（sign -1）的部分 */
function cut(
  poly: [number, number, number][],
  y: number,
  sign: 1 | -1,
): [number, number, number][] {
  const out: [number, number, number][] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const da = (a[1] - y) * sign;
    const db = (b[1] - y) * sign;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const k = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k]);
    }
  });
  return out;
}
