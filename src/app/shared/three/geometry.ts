/** 平面上的點 [x, z]（Three.js 的 y 朝上，地圖只看 x、z） */
export type XZ = [number, number];

function segmentDistance(px: number, pz: number, [ax, az]: XZ, [bx, bz]: XZ): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

/** 點到多邊形的距離：裡面為正、外面為負（跟 Blender 腳本的 signed_dist 一樣） */
export function signedDistance(x: number, z: number, poly: XZ[]): number {
  let d = Infinity;
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    d = Math.min(d, segmentDistance(x, z, a, b));
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside ? d : -d;
}
