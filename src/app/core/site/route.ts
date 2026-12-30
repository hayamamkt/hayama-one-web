/**
 * 騎過的路線：沿路每隔幾秒記一點，壓成一串文字存進資料庫，別的訪客再照著播出來（騎過的身影）。
 *
 * 寫法：`pier:0,0;1000,31;seaside_g:0,31;…`，每點是「那段路的千分之幾,第幾個 0.1 秒」，換了一段路才寫路的名字。
 * 記的是路的名字和比例，不是座標：島改版、路重鋪之後，只要那段路還在，身影就還騎在路上。
 */
export interface RoutePoint {
  edge: string;
  /** 在那段路的哪裡（0～1，從 a 端算） */
  k: number;
  /** 出發後幾秒 */
  t: number;
}

/** 幾秒記一點 */
const STEP = 2;
/** 停下來超過這麼多秒就不再計時：拍照、逛廣場的時候，身影不會站在路上發呆 */
const REST = 1.5;
/** 資料庫規則最多收 6000 個字，留一點餘裕 */
const LONGEST = 5800;
/** 太短的不算一趟 */
const SHORTEST = 20;

export class RouteRecorder {
  private points: RoutePoint[] = [];
  private t = 0;
  private rest = 0;
  private dir = 1;

  /** 每一格呼叫：在哪段路的哪裡（0～1）、往哪邊騎、車子有沒有在動 */
  add(dt: number, edge: string, k: number, dir: 1 | -1, moving: boolean): void {
    this.rest = moving ? 0 : this.rest + dt;
    if (this.rest <= REST && this.points.length) this.t += dt;
    const last = this.points.at(-1);
    if (!last) this.put(edge, k);
    else if (last.edge !== edge) {
      // 過了路口：上一段補到底，下一段從頭開始
      this.put(last.edge, this.dir > 0 ? 1 : 0);
      this.put(edge, dir > 0 ? 0 : 1);
    } else if (this.t - last.t >= STEP) this.put(edge, k);
    this.dir = dir;
  }

  /** 騎完了：交出這一趟；太短就是 null */
  finish(): string | null {
    let points = this.points;
    if (this.t < SHORTEST || new Set(points.map((p) => p.edge)).size < 2) return null;
    let text = encodeRoute(points);
    while (text.length > LONGEST) {
      // 太長了：路中間的點隔一個丟一個，路口的留著
      points = points.filter(
        (p, i) => i % 2 === 0 || p.edge !== points[i - 1]?.edge || p.edge !== points[i + 1]?.edge,
      );
      const next = encodeRoute(points);
      if (next.length === text.length) return null;
      text = next;
    }
    return text;
  }

  private put(edge: string, k: number): void {
    this.points.push({ edge, k, t: this.t });
  }
}

export function encodeRoute(points: readonly RoutePoint[]): string {
  let edge = '';
  return points
    .map((p) => {
      const head = p.edge === edge ? '' : `${p.edge}:`;
      edge = p.edge;
      return `${head}${Math.round(p.k * 1000)},${Math.round(p.t * 10)}`;
    })
    .join(';');
}

/** 讀回來；格式不對、時間倒退、有島上沒有的路就是 null（那個身影不出現） */
export function decodeRoute(text: string, known: (edge: string) => boolean): RoutePoint[] | null {
  const points: RoutePoint[] = [];
  let edge = '';
  for (const part of text.split(';')) {
    const m = /^(?:([a-z0-9_]+):)?(\d{1,4}),(\d{1,6})$/.exec(part);
    if (!m) return null;
    edge = m[1] ?? edge;
    const k = Number(m[2]) / 1000;
    const t = Number(m[3]) / 10;
    if (!known(edge) || k > 1 || t < (points.at(-1)?.t ?? 0)) return null;
    points.push({ edge, k, t });
  }
  return points.length >= 2 && points.at(-1)!.t >= SHORTEST ? points : null;
}

/** 第 t 秒騎到哪：在哪段路的哪裡、往哪邊騎（1 是往 b 端） */
export function routeAt(
  points: readonly RoutePoint[],
  t: number,
): { edge: string; k: number; dir: 1 | -1 } {
  let i = 1;
  while (i < points.length - 1 && points[i]!.t <= t) i++;
  let [a, b] = [points[i - 1]!, points[i]!];
  // 剛好夾在路口（上一段的底、下一段的頭）：用同一段路的那一邊
  if (a.edge !== b.edge) {
    const next = points[i + 1];
    if (next && next.edge === b.edge) [a, b] = [b, next];
    else [a, b] = [points[i - 2] ?? a, a];
  }
  const span = b.t - a.t;
  const u = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 1;
  return { edge: b.edge, k: a.k + (b.k - a.k) * u, dir: b.k >= a.k ? 1 : -1 };
}
