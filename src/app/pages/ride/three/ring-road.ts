import { MathUtils, Vector3 } from 'three';
import type { Edge, RoadNet } from './road';

/** (x, z) 這裡、高度 near 附近踩得到的表面多高；沒有就是 -Infinity */
export type FloorAt = (x: number, z: number, near: number) => number;

/** 每隔多遠取一點、轉彎時看前後多長來決定面向（公尺） */
const STEP = 1;
const TURN = 3;

/**
 * 繞島一圈的馬路：只走腳踏車騎得到的路，不抄近路。
 * 路網裡接得成一圈的走法，挑圍起來最大的那一圈；碼頭那種走到底的路接不成圈，不會走進去
 */
export class RingRoad {
  private readonly cum: number[] = [0];

  private constructor(
    private readonly points: Vector3[],
    private readonly floor: FloorAt,
  ) {
    points.forEach((p, i) =>
      this.cum.push(this.cum[i] + p.distanceTo(points[(i + 1) % points.length])),
    );
  }

  /** 路網接不成圈就是 null */
  static around(net: RoadNet, floor: FloorAt): RingRoad | null {
    let best: { points: Vector3[]; area: number } | null = null;
    for (const loop of loops(net)) {
      const points = loop.flatMap(walk);
      const area = signedArea(points);
      if (!best || Math.abs(area) > Math.abs(best.area)) best = { points, area };
    }
    if (!best) return null;
    if (best.area < 0) best.points.reverse(); // 每座島都繞同一個方向
    return new RingRoad(best.points, floor);
  }

  /** 繞一圈多長 */
  get length(): number {
    return this.cum[this.cum.length - 1];
  }

  /** 沿著路 d 的位置（踩在看得到的路面上）、面向；d 可以超過一圈或是負的 */
  at(d: number): [Vector3, number] {
    const p = this.point(d);
    const y = this.floor(p.x, p.z, p.y);
    if (Number.isFinite(y)) p.y = y;
    const [a, b] = [this.point(d - TURN / 2), this.point(d + TURN / 2)];
    return [p, Math.atan2(b.x - a.x, b.z - a.z)];
  }

  /** 路上離 p 最近的地方（沿著路的距離） */
  nearest(p: Vector3): number {
    let best = 0;
    this.points.forEach((q, i) => {
      if (q.distanceToSquared(p) < this.points[best].distanceToSquared(p)) best = i;
    });
    return this.cum[best];
  }

  private point(d: number): Vector3 {
    const s = MathUtils.euclideanModulo(d, this.length);
    const i =
      Math.max(
        1,
        this.cum.findIndex((v) => v > s),
      ) - 1;
    const f = (s - this.cum[i]) / (this.cum[i + 1] - this.cum[i] || 1);
    return this.points[i].clone().lerp(this.points[(i + 1) % this.points.length], f);
  }
}

/** 一段路，和往哪個方向走（1 是 a→b） */
type Leg = [Edge, 1 | -1];

/** 路網裡每一種「出發、不重複經過路口、回到原點」的走法 */
function loops(net: RoadNet): Leg[][] {
  const found: Leg[][] = [];
  const go = (start: string, node: string, legs: Leg[], seen: ReadonlySet<string>): void => {
    for (const { edge, dir } of net.exits(node)) {
      if (legs.some(([used]) => used === edge)) continue;
      const next = dir > 0 ? edge.data.b : edge.data.a;
      const path: Leg[] = [...legs, [edge, dir]];
      if (next === start) found.push(path);
      else if (!seen.has(next)) go(start, next, path, new Set(seen).add(next));
    }
  };
  for (const node of Object.keys(net.data.nodes)) go(node, node, [], new Set([node]));
  return found;
}

/** 沿著一段路取點；最後一點留給下一段的第一點 */
function walk([edge, dir]: Leg): Vector3[] {
  const n = Math.max(1, Math.round(edge.length / STEP));
  return Array.from({ length: n }, (_, i) => {
    const s = (i / n) * edge.length;
    return new Vector3(...edge.at(dir > 0 ? s : edge.length - s));
  });
}

/** 圍起來的面積，正負號是繞的方向 */
function signedArea(points: readonly Vector3[]): number {
  return points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    return sum + (a.x * b.z - b.x * a.z) / 2;
  }, 0);
}
