import { InstancedMesh, MathUtils, Matrix4, Mesh, type Object3D, Vector3 } from 'three';

/**
 * 島民走路用的格子圖：哪裡能站、從哪裡走得到哪裡。
 * 島載好時照地形、建築、樹木掃一遍畫出來（不是手畫的），島改版以後自己會跟著變。
 * 之後找路、量地面高度都是查表，不打射線。
 */

/** 一格多大（公尺）：跟地形的格子一樣，格子上的高度就是地形的頂點，腳才會踩在地上 */
const CELL = 0.6;
/** 離水面至少多高才算陸地（公尺）：沙灘留給石頭怪 */
const SHORE = 0.95;
/** 相鄰兩格最多差多高（公尺）：再陡就爬不上去 */
const CLIMB = 0.3;
/** 離地多高到多高之間有東西，就會撞到（公尺） */
const SHIN = 0.25;
const HEAD = 1.7;
/** 路比較貴：能不走就不走，要過馬路就直直過去；貼著東西走也貴一點 */
const ROAD_COST = 4;
const EDGE_COST = 1.5;

/** 島上這些大片的東西是地面，不是障礙 */
const FLOOR = /^(terrain|roads|runway|plaza|plaza_walk|rock_cave\w*|anchor_\w+)$/;
/** 車子走的路 */
const ROAD = /^(roads|runway)$/;
/** 踩得過去的植物 */
const SOFT = /Grass|Flowers/;

export type Spot = readonly [x: number, z: number];

export interface NavIsland {
  terrain: readonly Mesh[];
  /** 建築、路燈、河……島上所有的東西 */
  root: Object3D;
  /** 樹、灌木、石頭（GPU instancing） */
  plants: Object3D;
  /** 別進去的圓圈：廣場、別的島民的地盤 */
  keepOut: readonly { x: number; z: number; r: number }[];
}

export class NavGrid {
  private readonly solid: Uint8Array;
  private readonly road: Uint8Array;

  constructor(
    private readonly x0: number,
    private readonly z0: number,
    private readonly w: number,
    private readonly h: number,
    /** 每一格的地面高度；沒有地面是 -Infinity */
    private readonly ground: Float32Array,
  ) {
    this.solid = Uint8Array.from(ground, (y) => (y < SHORE ? 1 : 0));
    this.road = new Uint8Array(w * h);
  }

  /** 掃一遍整座島。分成好幾口氣做，不會卡住畫面 */
  static async survey({ terrain, root, plants, keepOut }: NavIsland): Promise<NavGrid> {
    root.updateWorldMatrix(true, true);
    plants.updateWorldMatrix(true, true);
    const grid = gridOf(terrain);
    const breath = breather();
    const fenced = (o: Object3D) =>
      keepOut.some((c) => Math.hypot(o.position.x - c.x, o.position.z - c.z) < c.r / 2);
    for (const o of [...root.children]) {
      await breath();
      if (FLOOR.test(o.name)) {
        if (ROAD.test(o.name)) grid.stamp(o, grid.road, -Infinity, Infinity);
      } else if (o.name === 'thing_river') grid.stamp(o, grid.solid, -Infinity, Infinity);
      else if (!fenced(o)) grid.stamp(o, grid.solid, SHIN, HEAD);
    }
    const trees: InstancedMesh[] = [];
    plants.traverse((o) => {
      if (o instanceof InstancedMesh && !SOFT.test((o.material as { name: string }).name))
        trees.push(o);
    });
    for (const t of trees) {
      await breath();
      grid.plant(t);
    }
    for (const { x, z, r } of keepOut) grid.fence(x, z, r);
    grid.widen();
    return grid;
  }

  /** 地面高度（四格之間內插）；島外是 -Infinity */
  heightAt(x: number, z: number): number {
    if (this.cell(x, z) < 0) return -Infinity;
    // 站在最外圈的格子上，也用裡面那一格來內插
    const u = MathUtils.clamp((x - this.x0) / CELL, 0, this.w - 1);
    const v = MathUtils.clamp((z - this.z0) / CELL, 0, this.h - 1);
    const i = Math.min(Math.floor(u), this.w - 2);
    const j = Math.min(Math.floor(v), this.h - 2);
    const [a, b] = [u - i, v - j];
    const k = j * this.w + i;
    const g = this.ground;
    return (
      (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) +
      (g[k + this.w] * (1 - a) + g[k + this.w + 1] * a) * b
    );
  }

  /** 站得下嗎 */
  isOpen(x: number, z: number): boolean {
    const k = this.cell(x, z);
    return k >= 0 && !this.solid[k];
  }

  isRoad(x: number, z: number): boolean {
    const k = this.cell(x, z);
    return k >= 0 && !!this.road[k];
  }

  /** 圍起來不讓進 */
  fence(x: number, z: number, r: number): void {
    const n = Math.ceil(r / CELL);
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        if (Math.hypot(i, j) * CELL > r) continue;
        const k = this.cell(x + i * CELL, z + j * CELL);
        if (k >= 0) this.solid[k] = 1;
      }
  }

  /** 離這裡最近、站得下的地方；r 公尺內都沒有就是 null */
  nearest(x: number, z: number, r = 6): Spot | null {
    let best: Spot | null = null;
    let least = r;
    const n = Math.ceil(r / CELL);
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const k = this.cell(x + i * CELL, z + j * CELL);
        if (k < 0 || this.solid[k]) continue;
        const at = this.center(k);
        const d = Math.hypot(at[0] - x, at[1] - z);
        if (d < least) [least, best] = [d, at];
      }
    return best;
  }

  /** 從這裡走得到的所有地方（不含路面） */
  reach(from: Spot): Spot[] {
    const start = this.cell(...from);
    if (start < 0 || this.solid[start]) return [];
    const seen = new Uint8Array(this.w * this.h);
    const queue = [start];
    seen[start] = 1;
    for (let q = 0; q < queue.length; q++)
      this.eachStep(queue[q], (to) => {
        if (!seen[to]) [seen[to], queue[queue.length]] = [1, to];
      });
    return queue.filter((k) => !this.road[k]).map((k) => this.center(k));
  }

  /** 走過去的路線（轉彎的地方），走不到是 null。不含起點 */
  path(from: Spot, to: Spot): Spot[] | null {
    const start = this.cell(...from);
    const goal = this.cell(...to);
    if (start < 0 || goal < 0 || this.solid[goal]) return null;
    const n = this.w * this.h;
    const cost = new Float64Array(n).fill(Infinity);
    const back = new Int32Array(n).fill(-1);
    const [gx, gz] = [goal % this.w, Math.floor(goal / this.w)];
    const guess = (k: number) => Math.hypot((k % this.w) - gx, Math.floor(k / this.w) - gz);
    const heap = new Heap();
    cost[start] = 0;
    heap.push(start, guess(start));
    for (let k = heap.pop(); k >= 0; k = heap.pop()) {
      if (k === goal) return this.straighten(back, start, goal);
      this.eachStep(k, (next, step) => {
        const c = cost[k] + step * (this.road[next] ? ROAD_COST : this.tight(next) ? EDGE_COST : 1);
        if (c >= cost[next]) return;
        cost[next] = c;
        back[next] = k;
        heap.push(next, c + guess(next));
      });
    }
    return null;
  }

  /** 直直走過去會不會撞到東西、太陡，或多走路面 */
  clear(a: Spot, b: Spot, roads = false): boolean {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2));
    let last = this.cell(...a);
    for (let i = 1; i <= n; i++) {
      const k = this.cell(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n);
      if (k < 0 || this.solid[k] || (!roads && this.road[k])) return false;
      if (Math.abs(this.ground[k] - this.ground[last]) > CLIMB * 1.5) return false;
      last = k;
    }
    return true;
  }

  // ---- 畫格子 ----

  /** 這個東西的每個三角形，離地 low～high 之間的部分畫到 mask 上 */
  private stamp(root: Object3D, mask: Uint8Array, low: number, high: number): void {
    const v = new Vector3();
    root.traverseVisible((o) => {
      if (!(o instanceof Mesh)) return;
      const at = o.geometry.attributes['position']!;
      const p = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++)
        v.fromBufferAttribute(at, i)
          .applyMatrix4(o.matrixWorld)
          .toArray(p, i * 3);
      const index = o.geometry.index;
      const corners = index ? index.count : at.count;
      for (let t = 0; t < corners; t += 3) {
        const [a, b, c] = [0, 1, 2].map((i) => 3 * (index ? index.getX(t + i) : t + i));
        const side = (m: number, n: number) =>
          Math.hypot(p[m] - p[n], p[m + 1] - p[n + 1], p[m + 2] - p[n + 2]);
        const steps = Math.ceil(Math.max(side(a, b), side(b, c), side(c, a)) / (CELL * 0.8));
        for (let i = 0; i <= steps; i++)
          for (let j = 0; j <= steps - i; j++) {
            const [f, g] = steps ? [i / steps, j / steps] : [0, 0];
            const e = 1 - f - g;
            const k = this.cell(
              e * p[a] + f * p[b] + g * p[c],
              e * p[a + 2] + f * p[b + 2] + g * p[c + 2],
            );
            if (k < 0 || mask[k]) continue;
            const up = e * p[a + 1] + f * p[b + 1] + g * p[c + 1] - this.ground[k];
            if (up >= low && up <= high) mask[k] = 1;
          }
      }
    });
  }

  /** 樹幹、灌木、石頭：先找出模型低處有哪些點，每一棵只搬那幾點 */
  private plant(trees: InstancedMesh): void {
    const at = trees.geometry.attributes['position']!;
    const m = new Matrix4();
    const p = new Vector3();
    const each = (visit: () => void) => {
      for (let n = 0; n < trees.count; n++) {
        trees.getMatrixAt(n, m);
        m.premultiply(trees.matrixWorld);
        visit();
      }
    };
    let size = 0; // 最大的那棵放大幾倍（清掉的縮成 0）
    each(() => (size = Math.max(size, m.getMaxScaleOnAxis())));
    let floor = Infinity;
    for (let i = 0; i < at.count; i++) floor = Math.min(floor, at.getY(i));
    const low = new Map<string, Vector3>();
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      if ((p.y - floor) * size > HEAD * 2) continue;
      low.set([p.x, p.y, p.z].map((n) => Math.round((n * size) / 0.25)).join(), p.clone());
    }
    each(() => {
      for (const q of low.values()) {
        p.copy(q).applyMatrix4(m);
        const k = this.cell(p.x, p.z);
        if (k >= 0 && p.y - this.ground[k] < HEAD && p.y > this.ground[k] - 1) this.solid[k] = 1;
      }
    });
  }

  /** 障礙往外長一格：島民有肩膀，不能貼著牆走 */
  private widen(): void {
    const was = this.solid.slice();
    for (let k = 0; k < was.length; k++) {
      if (was[k]) continue;
      const i = k % this.w;
      this.solid[k] =
        (i > 0 && was[k - 1]) ||
        (i < this.w - 1 && was[k + 1]) ||
        was[k - this.w] ||
        was[k + this.w]
          ? 1
          : 0;
    }
  }

  // ---- 找路 ----

  /** 旁邊就是障礙 */
  private tight(k: number): boolean {
    return !!(
      this.solid[k - 1] ||
      this.solid[k + 1] ||
      this.solid[k - this.w] ||
      this.solid[k + this.w]
    );
  }

  /** 一步能走到的格子；斜著走的時候兩邊都要空，不切過牆角 */
  private eachStep(k: number, visit: (to: number, dist: number) => void): void {
    const i = k % this.w;
    const j = Math.floor(k / this.w);
    for (const [di, dj] of STEPS) {
      if (i + di < 0 || i + di >= this.w || j + dj < 0 || j + dj >= this.h) continue;
      const to = k + di + dj * this.w;
      const far = di && dj ? Math.SQRT2 : 1;
      if (this.solid[to] || Math.abs(this.ground[to] - this.ground[k]) > CLIMB * far) continue;
      if (di && dj && (this.solid[k + di] || this.solid[k + dj * this.w])) continue;
      visit(to, far);
    }
  }

  /** 一格一格的路線拉直：看得到的下一個轉角就直接走過去 */
  private straighten(back: Int32Array, start: number, goal: number): Spot[] {
    const cells: Spot[] = [];
    for (let k = goal; k !== start; k = back[k]) cells.push(this.center(k));
    cells.reverse();
    const out: Spot[] = [];
    let from = this.center(start);
    for (let i = 0; i < cells.length;) {
      let far = i;
      for (let j = i + 1; j < cells.length && j < i + 30; j++)
        if (this.clear(from, cells[j])) far = j;
      out.push((from = cells[far]));
      i = far + 1;
    }
    return out;
  }

  private cell(x: number, z: number): number {
    const i = Math.round((x - this.x0) / CELL);
    const j = Math.round((z - this.z0) / CELL);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }

  private center(k: number): Spot {
    return [this.x0 + (k % this.w) * CELL, this.z0 + Math.floor(k / this.w) * CELL];
  }
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** 照地形的頂點排格子：同一格有好幾個頂點（崖壁）記最高的 */
function gridOf(terrain: readonly Mesh[]): NavGrid {
  const p = new Vector3();
  const [lo, hi] = [new Vector3(Infinity, 0, Infinity), new Vector3(-Infinity, 0, -Infinity)];
  const each = (visit: () => void) => {
    for (const mesh of terrain) {
      const at = mesh.geometry.attributes['position']!;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        visit();
      }
    }
  };
  each(() => {
    lo.min(p);
    hi.max(p);
  });
  const w = Math.round((hi.x - lo.x) / CELL) + 1;
  const h = Math.round((hi.z - lo.z) / CELL) + 1;
  const ground = new Float32Array(w * h).fill(-Infinity);
  each(() => {
    const k = Math.round((p.z - lo.z) / CELL) * w + Math.round((p.x - lo.x) / CELL);
    ground[k] = Math.max(ground[k], p.y);
  });
  return new NavGrid(lo.x, lo.z, w, h, ground);
}

/** 連續做超過 BREATH 毫秒就讓畫面先畫一格 */
const BREATH = 6;
function breather(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < BREATH) return;
    await new Promise((done) => setTimeout(done));
    since = performance.now();
  };
}

/** 最小的先出來 */
class Heap {
  private readonly items: number[] = [];
  private readonly keys: number[] = [];

  push(item: number, key: number): void {
    let i = this.items.length;
    this.items.push(item);
    this.keys.push(key);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.keys[up] <= this.keys[i]) break;
      this.swap(i, up);
      i = up;
    }
  }

  /** 空了是 -1 */
  pop(): number {
    if (!this.items.length) return -1;
    const top = this.items[0];
    this.swap(0, this.items.length - 1);
    this.items.pop();
    this.keys.pop();
    for (let i = 0; ;) {
      let least = i;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < this.items.length && this.keys[c] < this.keys[least]) least = c;
      if (least === i) return top;
      this.swap(i, least);
      i = least;
    }
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}
