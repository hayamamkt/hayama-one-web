/** 平面上的點 [x, z]（Three.js 的 y 朝上，地圖只看 x、z） */
export type XZ = [number, number];

/** 距離的平方：海面有幾萬個點要量，最後再開一次根號就好 */
function segmentDistance2(px: number, pz: number, [ax, az]: XZ, [bx, bz]: XZ): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  const x = px - ax - t * dx;
  const z = pz - az - t * dz;
  return x * x + z * z;
}

/** 點到多邊形的距離：裡面為正、外面為負（跟 Blender 腳本的 signed_dist 一樣） */
export function signedDistance(x: number, z: number, poly: XZ[]): number {
  let d2 = Infinity;
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    d2 = Math.min(d2, segmentDistance2(x, z, a, b));
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  const d = Math.sqrt(d2);
  return inside ? d : -d;
}
