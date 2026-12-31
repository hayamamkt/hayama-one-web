import type { CaveMouth } from '../../../shared/three/cave-mood';
import type { XZ } from '../../../shared/three/geometry';
import type { GrassMask } from '../../../shared/three/meadow';
import type { WalkerPath } from '../../../shared/three/walker';
import type { FishRiver } from '../../../shared/three/river-fish';
import type { RiverMouth } from '../../../shared/three/river-mouth';
import type { RideIsland } from '../../../core/site/ride';
import type { Trail } from './plaza-walk';

/**
 * 騎腳踏車的路網（資料由 tools/blender/build_ride.py、本島由 build_island.py 產生，放在 /models/ride/<島>.json）。
 * 路口（node）之間是一段段的路（edge），每段路是沿路每 0.5 取一點的折線。
 * 這裡只管「在路上的哪裡、往哪走、到路口可以往哪去」，不碰 Three.js 的畫面。
 */

/** 路的名字：岔路按鈕上顯示的字（文案在字典的 ride.roads） */
export type RoadName =
  | 'harbor'
  | 'coast'
  | 'ring'
  | 'mountain'
  | 'lake'
  | 'lighthouse'
  | 'meadow'
  | 'cliff'
  | 'field'
  | 'windmill'
  | 'farm'
  | 'seaside'
  | 'plaza'
  | 'terrace'
  | 'grove'
  | 'scarecrow'
  | 'back';

export interface EdgeData {
  id: string;
  a: string;
  b: string;
  /** road 是柏油公路、trail 是碎石或泥土小路 */
  kind: 'road' | 'trail';
  name: RoadName;
  pts: [number, number, number][];
}

/** 打卡點：騎到 at 就從 cam 看向 look 拍一張明信片 */
export interface SpotData {
  id: string;
  at: [number, number, number];
  cam: [number, number, number];
  look: [number, number, number];
  /** 上下視角（度）；沒給就用預設的 */
  fov?: number;
  /** 最佳拍照點（不告訴玩家）：在這附近停下來拍這個景點，評分多加分 */
  best?: [number, number, number];
  /** 景點是島上哪幾個物件（名字）：照它們真正的形狀量照片拍到多少。沒有就用 cam、look 猜一個框 */
  parts?: string[];
}

export interface RideData {
  outline: XZ[];
  /** 路口位置 [x, y, z]；dock 是碼頭末端，騎車從這裡出發、回到這裡結束 */
  nodes: Record<string, [number, number, number]>;
  edges: EdgeData[];
  /** 小帆船停的位置 */
  boat: XZ;
  /** 會亮的燈 [x, y, z] */
  lamps: [number, number, number][];
  /** 打卡點（明信片） */
  spots: SpotData[];
  /** 寶箱怪蹲的地方（本島山洞裡）：箱底的位置、正面朝向（洞口那邊） */
  mimic?: { at: [number, number, number]; facing: [number, number] };
  /** 山洞（本島）：洞口在地面的正中央、朝外的方向 */
  cave?: CaveMouth;
  /** 路燈放大了幾倍（本島是 2）：燈光照多遠跟著放大。沒有就是 1 */
  scale?: number;
  /** 稻草人站的地方 [x, y, z]（本島）：放美術做的稻草人模型，也是拍照的景點 */
  scarecrow?: [number, number, number];
  /** 拍照評語要用的風景：樹 [x, y, z, 樹冠半徑]、花 [x, y, z, 這一格幾朵] */
  scenery?: {
    trees: [number, number, number, number][];
    flowers?: [number, number, number, number][];
  };
  /** 草地遮罩圖（<模型>.grass.png）蓋住的範圍：鋪會隨風擺的草皮 */
  grass?: GrassMask;
  /** 吊飾小舖的分店蓋在哪、面向哪裡（離島；本島的在 koko-spot.ts） */
  shop?: { at: [number, number, number]; facing: number };
  /** 街機小螃蟹繞圈的地方（本島，電玩館前面） */
  walker?: WalkerPath;
  /** 下車以後可以走的步道（本島：廣場到作品陳列館、繞陳列館一圈） */
  trails?: Trail[];
  /** 河裡的魚游的河段 [x, 水面高度, z, 水道半寬] */
  fish?: FishRiver;
  /** 河口的水邊（本島） */
  mouth?: RiverMouth;
}

export const START_NODE = 'dock';

/** 一段路：累計長度先算好，用「離起點多遠」就能查到位置 */
export class Edge {
  readonly length: number;
  private readonly cum: number[];

  constructor(readonly data: EdgeData) {
    this.cum = [0];
    const p = data.pts;
    for (let i = 1; i < p.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
    }
    this.length = this.cum[this.cum.length - 1];
  }

  /** 離 a 端 s 的位置 [x, y, z]（超出兩端就停在端點） */
  at(s: number): [number, number, number] {
    const p = this.data.pts;
    const d = Math.min(this.length, Math.max(0, s));
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const span = this.cum[hi] - this.cum[lo] || 1;
    const t = (d - this.cum[lo]) / span;
    const [ax, ay, az] = p[lo];
    const [bx, by, bz] = p[hi];
    return [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
  }

  /** 路上離 (x, z) 最近的那一點：離 a 端多遠（s）、離路多遠（d） */
  nearest(x: number, z: number): { s: number; d: number } {
    const p = this.data.pts;
    let best = { s: 0, d: Infinity };
    for (let i = 1; i < p.length; i++) {
      const [ax, , az] = p[i - 1];
      const dx = p[i][0] - ax;
      const dz = p[i][2] - az;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best.d) best = { s: this.cum[i - 1] + (this.cum[i] - this.cum[i - 1]) * t, d };
    }
    return best;
  }

  /** 從 a 往 b 方向、在 s 附近的行進方向角（atan2(dx, dz)，跟 Three.js 的 rotation.y 一樣） */
  heading(s: number, span = 1.5): number {
    const [x0, , z0] = this.at(s - span / 2);
    const [x1, , z1] = this.at(s + span / 2);
    return Math.atan2(x1 - x0, z1 - z0);
  }

  /** 坡度（往 b 走每前進 1 爬升多少） */
  slope(s: number, span = 2): number {
    const a = Math.max(0, Math.min(this.length - span, s - span / 2));
    return (this.at(a + span)[1] - this.at(a)[1]) / span;
  }
}

/** 在路上的位置：哪段路、離 a 端多遠、往哪個方向走（1 是 a→b） */
export interface Place {
  edge: Edge;
  s: number;
  dir: 1 | -1;
}

/** 路口的一個去處 */
export interface Exit {
  edge: Edge;
  dir: 1 | -1;
  name: RoadName;
  /** 轉多少（弧度）：正的往左、負的往右 */
  turn: number;
}

export class RoadNet {
  readonly edges: Edge[];

  constructor(readonly data: RideData) {
    this.edges = data.edges.map((e) => new Edge(e));
  }

  /** 從某個路口出發的位置（只有一條路時用，例如碼頭） */
  start(node = START_NODE): Place {
    const [exit] = this.exits(node);
    return { edge: exit.edge, s: exit.dir > 0 ? 0 : exit.edge.length, dir: exit.dir };
  }

  /** 正在往哪個路口走 */
  nodeAhead(p: Place): string {
    return p.dir > 0 ? p.edge.data.b : p.edge.data.a;
  }

  /** 離前面的路口還有多遠 */
  remaining(p: Place): number {
    return p.dir > 0 ? p.edge.length - p.s : p.s;
  }

  /** 行進方向角（已經考慮往哪個方向走） */
  heading(p: Place): number {
    const h = p.edge.heading(p.s);
    return p.dir > 0 ? h : h + Math.PI;
  }

  /** 行進方向的坡度：上坡為正 */
  slope(p: Place): number {
    return p.edge.slope(p.s) * p.dir;
  }

  /**
   * 到了某個路口可以往哪去（不含來的那條路），由左排到右。
   * from 是來的那段路，沒給就列出所有的路（出發時用）
   */
  exits(node: string, from?: Place): Exit[] {
    const arrive = from
      ? this.heading({ ...from, s: from.dir > 0 ? from.edge.length - 1.5 : 1.5 })
      : 0;
    const out: Exit[] = [];
    for (const edge of this.edges) {
      if (from && edge === from.edge) continue;
      for (const dir of [1, -1] as const) {
        if ((dir > 0 ? edge.data.a : edge.data.b) !== node) continue;
        const leave = edge.heading(dir > 0 ? 1.5 : edge.length - 1.5) + (dir > 0 ? 0 : Math.PI);
        out.push({ edge, dir, name: edge.data.name, turn: wrap(leave - arrive) });
      }
    }
    return out.sort((a, b) => b.turn - a.turn);
  }

  /** 路網上離 (x, z) 最近的那一點：哪段路、離 a 端多遠、離路多遠 */
  locate(x: number, z: number): { edge: Edge; s: number; d: number } {
    let best: { edge: Edge; s: number; d: number } | null = null;
    for (const edge of this.edges) {
      const hit = edge.nearest(x, z);
      if (!best || hit.d < best.d) best = { edge, ...hit };
    }
    return best!;
  }

  /** 沒有選的時候走哪條：最直的那條 */
  straightest(exits: Exit[]): Exit {
    return exits.reduce((best, e) => (Math.abs(e.turn) < Math.abs(best.turn) ? e : best));
  }

  /** 照這串路名從碼頭一路接下去，每段往哪個方向騎。接不起來是寫錯了 */
  follow(ids: readonly string[]): Exit[] {
    let node = START_NODE;
    let from: Place | undefined;
    return ids.map((id) => {
      const exit = this.exits(node, from).find((e) => e.edge.data.id === id);
      if (!exit) throw new Error(`從 ${node} 接不到 ${id}`);
      from = this.enter(exit, 0);
      node = this.nodeAhead(from);
      return exit;
    });
  }

  /** 選了某個去處之後的位置；overflow 是超過路口多走的距離 */
  enter(exit: Exit, overflow: number): Place {
    const s = exit.dir > 0 ? overflow : exit.edge.length - overflow;
    return { edge: exit.edge, s, dir: exit.dir };
  }
}

/** 路上的一顆星星：在哪段路、離 a 端多遠、位置（路面上） */
export interface StarPlace {
  edge: Edge;
  s: number;
  at: [number, number, number];
}

/** 星星大約隔多遠一顆 */
export const STAR_GAP = 55;

/**
 * 沿路擺星星（星星挑戰）：每段路平均分成幾段，每段的中間一顆，最短的路也至少一顆。
 * 不靠亂數，同一座島每次都擺在一樣的地方，挑戰朋友的時間才比得起來
 */
export function starPlaces(net: RoadNet, gap = STAR_GAP): StarPlace[] {
  return net.edges.flatMap((edge) => {
    const n = Math.max(1, Math.round(edge.length / gap));
    return Array.from({ length: n }, (_, k) => {
      const s = ((k + 0.5) * edge.length) / n;
      return { edge, s, at: edge.at(s) };
    });
  });
}

/**
 * 星星挑戰走的路：從碼頭出發，一趟經過每一段路，星星全部吃得完，不用選岔路。
 * 本島的 seaside_w 要走兩次（路口是單數條路，沒辦法全部只走一次），最後停在碼頭路口。
 */
export const STAR_LAPS: Record<RideIsland, readonly string[]> = {
  home: [
    'pier',
    'grove',
    'terrace',
    'seaside_e',
    'seaside_w',
    'scarecrow',
    'back',
    'back_e',
    'plaza',
    'seaside_w',
    'seaside_g',
  ],
  fuji: ['pier', 'east', 'cape', 'lake', 'shore', 'fifth'],
  cape: ['pier', 'meadow', 'cliff_e', 'cape_e', 'shore_e', 'shore_w', 'cape_w', 'cliff_w'],
  sunflower: ['pier', 'windmill', 'field', 'farm'],
};

/** 角度收到 -π～π */
export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
