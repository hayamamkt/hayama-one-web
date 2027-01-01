import {
  BufferAttribute,
  Color,
  type InterleavedBufferAttribute,
  MathUtils,
  Matrix4,
  type Object3D,
  type SkinnedMesh,
  Vector3,
} from 'three';

/** 裙子和下襬蓋住腿的上衣：坐下、騎車時要重新擺 */
export const SKIRTS: readonly string[] = [
  'Bottom_Pleat',
  'Bottom_Long',
  'Bottom_Tier',
  'Bottom_Tutu',
  'Top_Frock',
  'Top_Yukata',
  'Top_Party',
];

/** 裙子裡的安全褲在模型上染的顏色（頂點色）：它包在腿上，跟著骨頭走就好 */
const SHORTS = ['e1d5d9', 'dbcbc5'];
/** 比髖骨高多少（公尺）以下才重新擺，再上面照原本的 */
const WAIST = 0.05;
/** 腰上下這麼多公尺以內的頂點，拿來量腰圍 */
const RING = 0.06;
/** 布離腿、離椅面多遠 */
const LOOSE = 0.032;
const ON_SEAT = 0.005;
/** 前面的裙襬要垂到大腿底下再低這麼多 */
const COVER = 0.02;
/** 膝蓋伸出椅面越遠，裙襬要垂得越低，從地面往上看才看不進去（約 25 度） */
const PEEK = 0.47;
/** 裙褶、裡層外層的起伏留多少（公尺） */
const RELIEF = 0.018;
/** 轉彎的地方前後這麼長一段取平均，折得圓一點（公尺） */
const SOFT = 0.04;
/** 兩腿中間，布從一條腿換到另一條腿的寬度（一半，公尺） */
const BETWEEN = 0.05;
/** 離正中間這麼近要讓開車架，這麼遠就不用管它（公尺） */
const TUBE = [0.03, 0.07] as const;
/** 騎車時最長垂到椅墊下面幾公尺，才不會碰到踏板；後面短一點，離輪子遠一點 */
const RIDE_DROP = 0.14;
const BACK_DROP = 0.04;
/** 腿分幾節量 */
const SLICES = 8;
/** 裙子一圈、由上到下各分幾格，量平均有多寬 */
const TURNS = 9;
const ROWS = 9;

/** 坐在什麼上面（騎士自己的座標，公尺） */
export interface Seat {
  /** 椅面多高、前緣在哪 */
  readonly y: number;
  readonly edge: number;
  /** 腳踏車：車架從椅墊前面往前 [前後, 多高]，由後往前排；裙子不能穿過去 */
  readonly frame?: readonly (readonly [number, number])[];
}

/** 裙子的一種擺法：每個網格一份頂點（模型自己的單位，會再跟著骨頭動） */
export type Drape = readonly Float32Array[];

const { clamp, lerp, smoothstep } = MathUtils;
type Attribute = BufferAttribute | InterleavedBufferAttribute;

/** 網格的頂點照骨頭擺到騎士座標。骨頭的矩陣一次算好，一個個頂點再混 */
class Poser {
  private readonly bones: Matrix4[];
  private readonly index: Attribute;
  private readonly weight: Attribute;

  constructor(private readonly mesh: SkinnedMesh) {
    this.bones = mesh.skeleton.bones.map(() => new Matrix4());
    this.index = mesh.geometry.getAttribute('skinIndex');
    this.weight = mesh.geometry.getAttribute('skinWeight');
  }

  /** 換了姿勢：骨頭重新算 */
  update(toBody: Matrix4): void {
    const { bones, boneInverses } = this.mesh.skeleton;
    this.bones.forEach((m, b) =>
      m
        .multiplyMatrices(toBody, bones[b].matrixWorld)
        .multiply(boneInverses[b])
        .multiply(this.mesh.bindMatrix),
    );
  }

  matrix(i: number, out: Matrix4): Matrix4 {
    out.elements.fill(0);
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const w = this.weight.getComponent(i, j);
      if (!w) continue;
      const from = this.bones[this.index.getComponent(i, j)].elements;
      for (let e = 0; e < 16; e++) out.elements[e] += from[e] * w;
      total += w;
    }
    return out.multiplyScalar(1 / (total || 1));
  }

  /** 這個頂點最聽哪根骨頭的 */
  main(i: number): string {
    let best = 0;
    for (let j = 1; j < 4; j++)
      if (this.weight.getComponent(i, j) > this.weight.getComponent(i, best)) best = j;
    return this.mesh.skeleton.bones[this.index.getComponent(i, best)].name;
  }
}

/** 這個頂點是不是裙子裡的安全褲 */
function isShorts(mesh: SkinnedMesh, i: number): boolean {
  const tint = mesh.geometry.getAttribute('color');
  return !!tint && SHORTS.includes(new Color().fromBufferAttribute(tint, i).getHexString());
}

type Side = 'L' | 'R';
/** 腿上的一個頂點 */
interface LegPoint {
  readonly poser: Poser;
  readonly pos: Attribute;
  readonly i: number;
  readonly thigh: boolean;
  readonly foot: boolean;
}

/** 一條大腿現在的樣子 */
interface Thigh {
  /** 從根部到膝蓋，每一節最高、最低的地方 */
  readonly top: readonly number[];
  readonly bottom: readonly number[];
  readonly from: number;
  readonly knee: number;
  /** 最外側在哪 */
  readonly out: number;
  /** 坐著時前面的裙襬垂到多低、那裡的腳伸到多前面 */
  readonly hem: number;
  readonly toe: number;
}

/** 大腿某個前後位置的高度 */
function along(values: readonly number[], thigh: Thigh, z: number): number {
  const t = (z - thigh.from) / (thigh.knee - thigh.from);
  const at = clamp(t * SLICES - 0.5, 0, SLICES - 1);
  const k = Math.min(Math.floor(at), SLICES - 2);
  return lerp(values[k], values[k + 1], at - k);
}

/** 量一條腿（皮膚、襪子和鞋子的網格）：體型調過、穿長靴都對 */
function measure(
  points: readonly LegPoint[],
  side: Side,
  hip: Vector3,
  knee: Vector3,
  seat: Seat,
): Thigh {
  const thigh: Vector3[] = [];
  const shin: Vector3[] = [];
  const m = new Matrix4();
  for (const { poser, pos, i, ...part } of points) {
    const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(poser.matrix(i, m));
    const above = part.thigh || (!part.foot && p.y > knee.y - 0.03);
    (above ? thigh : shin).push(p);
  }
  const from = hip.z;
  const end = Math.max(knee.z, ...thigh.map((p) => p.z));
  const size = (end - from) / SLICES;
  const slices = Array.from({ length: SLICES }, (_, k) =>
    thigh.filter((p) => Math.abs(p.z - from - (k + 0.5) * size) <= size * 1.2).map((p) => p.y),
  );
  const bottom = slices.map((ys) => Math.min(knee.y, ...ys));
  // 裙襬垂到的那一截小腿和腳背（小孩的腳懸空，長靴比較粗）也要包在裡面
  const hidden = seat.y - Math.max(0, end + LOOSE - seat.edge) * PEEK;
  const hem = Math.min(bottom[SLICES - 1], hidden) - COVER;
  const inside = seat.frame ? thigh : [...thigh, ...shin.filter((p) => p.y > hem - 0.01)];
  const xs = inside.map((p) => p.x);
  return {
    top: slices.map((ys) => Math.max(knee.y, ...ys)),
    bottom,
    from,
    knee: end,
    out: side === 'L' ? Math.max(...xs) : Math.min(...xs),
    hem,
    toe: Math.max(...inside.map((p) => p.z)),
  };
}

/** 裙子的一個頂點，在站著的裙子上的位置 */
interface Spot {
  readonly mesh: number;
  readonly i: number;
  /** 從腰（0）到裙襬（1） */
  readonly down: number;
  /** 朝哪邊：0 是正前方，±π 是正後方 */
  readonly turn: number;
  readonly far: number;
  readonly shorts: boolean;
}

/** 每個方向、每個高度平均多寬：比它寬的是外層和褶子凸起來的地方 */
class Girth {
  private readonly sum = new Float32Array(TURNS * ROWS);
  private readonly count = new Float32Array(TURNS * ROWS);

  constructor(spots: readonly Spot[]) {
    for (const s of spots)
      this.each(s, (cell, w) => {
        this.sum[cell] += s.far * w;
        this.count[cell] += w;
      });
  }

  /** 這一點比平均凸出來幾成 */
  bump(s: Spot): number {
    let sum = 0;
    let all = 0;
    this.each(s, (cell, w) => {
      if (!this.count[cell]) return;
      sum += (this.sum[cell] / this.count[cell]) * w;
      all += w;
    });
    return all && sum ? s.far / (sum / all) - 1 : 0;
  }

  private each(s: Spot, use: (cell: number, weight: number) => void): void {
    const x = (Math.abs(s.turn) / Math.PI) * (TURNS - 1);
    const y = s.down * (ROWS - 1);
    const [cx, cy] = [Math.min(Math.floor(x), TURNS - 2), Math.min(Math.floor(y), ROWS - 2)];
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      use(
        (cy + dy) * TURNS + cx + dx,
        (dx ? x - cx : 1 - x + cx) * (dy ? y - cy : 1 - y + cy) + 1e-6,
      );
  }
}

/** 車架在這個前後位置多高 */
function frameTop(frame: NonNullable<Seat['frame']>, z: number): number {
  const k = frame.findIndex(([at]) => at >= z);
  if (k <= 0) return (k ? frame[frame.length - 1] : frame[0])[1];
  const [[z0, y0], [z1, y1]] = [frame[k - 1], frame[k]];
  return lerp(y0, y1, (z - z0) / (z1 - z0));
}

/** 車架前面越來越高：裙子中間最前面只能到哪，才垂得下去遮住裡面 */
function tuck({ y, edge, frame }: Seat): number {
  if (!frame) return Infinity;
  let z = edge;
  while (z < frame[frame.length - 1][0] && frameTop(frame, z) + LOOSE < y - (z - edge) * PEEK)
    z += 0.01;
  return z;
}

/**
 * 坐下、騎車時的裙子：像一塊布蓋在腿上。從腰往外攤平，蓋過大腿，到膝蓋前面、兩側和背後再垂下去。
 * 每個姿勢的樣子只算一次（drape），之後在幾個樣子之間慢慢換（wear），不用每一格算布料。
 * 站著的模型、骨頭的權重都不動；換回站著的樣子就是原本那份頂點。
 */
export class Skirt {
  private readonly parts: {
    mesh: SkinnedMesh;
    stand: Attribute;
    from: Float32Array;
    now: BufferAttribute;
    poser: Poser;
  }[];
  private readonly posers: Poser[];
  private readonly legs: Record<Side, LegPoint[]> = { L: [], R: [] };
  private readonly spots: readonly Spot[];
  private readonly bumps: readonly number[];
  /** 腰那一圈的頂點 */
  private readonly ring: { mesh: number; i: number }[] = [];
  /** 腰到裙襬多長（公尺） */
  private length = 0;
  private standing = true;

  constructor(
    meshes: readonly SkinnedMesh[],
    legs: readonly SkinnedMesh[],
    private readonly root: Object3D,
  ) {
    this.parts = meshes.map((mesh) => {
      const stand = mesh.geometry.getAttribute('position');
      const from = new Float32Array(stand.count * 3);
      for (let i = 0; i < stand.count; i++)
        from.set([stand.getX(i), stand.getY(i), stand.getZ(i)], i * 3);
      const now = new BufferAttribute(from.slice(), 3);
      return { mesh, stand, from, now, poser: new Poser(mesh) };
    });
    const skins = legs.map((mesh) => ({ mesh, poser: new Poser(mesh) }));
    for (const { mesh, poser } of skins) {
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const [, part, side] = /^(UpperLeg|LowerLeg|Foot)(L|R)/.exec(poser.main(i)) ?? [];
        if (!part) continue;
        const point = { poser, pos, i, thigh: part === 'UpperLeg', foot: part === 'Foot' };
        this.legs[side as Side].push(point);
      }
    }
    this.posers = [...this.parts, ...skins].map((p) => p.poser);
    this.spots = this.findSpots();
    const girth = new Girth(this.spots.filter((s) => !s.shorts));
    this.bumps = this.spots.map((s) => girth.bump(s));
  }

  /** 換上幾種擺法混起來的樣子，[擺法, 幾成]，加起來是 1；空的就是站著 */
  wear(mix: readonly (readonly [Drape | null, number])[]): void {
    const used = mix.filter(([, k]) => k > 0);
    const standing = used.every(([drape]) => !drape);
    if (standing && this.standing) return;
    this.standing = standing;
    this.parts.forEach(({ mesh, stand, from, now }, n) => {
      mesh.geometry.setAttribute('position', standing ? stand : now);
      if (standing) return;
      const out = now.array as Float32Array;
      out.fill(0);
      for (const [drape, k] of used) {
        const shape = drape?.[n] ?? from;
        for (let i = 0; i < out.length; i++) out[i] += shape[i] * k;
      }
      now.needsUpdate = true;
    });
  }

  /** 照骨頭現在的姿勢，算裙子蓋在腿上的樣子 */
  drape(seat: Seat): Drape {
    // 連車子（外面那幾層）一起更新：車子剛騎走、矩陣還沒算的話，腿和裙子會差一大截
    this.root.updateWorldMatrix(true, true);
    const toBody = this.root.matrixWorld.clone().invert();
    for (const poser of this.posers) poser.update(toBody);
    const shapes = this.parts.map(({ from }) => from.slice());
    const at = (name: string) =>
      new Vector3()
        .setFromMatrixPosition(this.root.getObjectByName(name)!.matrixWorld)
        .applyMatrix4(toBody);
    const leg = (side: Side) =>
      measure(this.legs[side], side, at(`UpperLeg${side}`), at(`LowerLeg${side}`), seat);
    const [left, right] = [leg('L'), leg('R')];
    const m = new Matrix4();

    // 腰那一圈在哪裡
    const ring = this.ring.map((r) => this.posed(r, m));
    const [xs, zs] = [ring.map((p) => p.x), ring.map((p) => p.z)];
    const waist = {
      y: ring.reduce((sum, p) => sum + p.y, 0) / ring.length,
      x: (Math.max(...xs) + Math.min(...xs)) / 2,
      half: (Math.max(...xs) - Math.min(...xs)) / 2,
      front: Math.max(...zs),
      back: Math.min(...zs),
    };
    const from = (left.from + right.from) / 2;
    const inFront = tuck(seat);
    const back = waist.back - LOOSE;
    const edges = {
      L: Math.max(left.out, waist.x + waist.half) + LOOSE,
      R: Math.min(right.out, waist.x - waist.half) - LOOSE,
    };
    /** 兩條腿高低不一樣：左邊照左腿、右邊照右腿，中間斜斜接過去 */
    const both = (x: number, of: (thigh: Thigh) => number, lean = 0) =>
      lerp(of(right), of(left), smoothstep(x - waist.x + lean, -BETWEEN, BETWEEN));
    /** 一樣，但中間偏向抬得高、伸得遠的那條腿，膝蓋才不會從中間戳出來 */
    const over = (x: number, of: (thigh: Thigh) => number) =>
      both(x, of, BETWEEN * clamp((of(left) - of(right)) / 0.05, -1, 1));
    const cover = (x: number, z: number) => over(x, (leg) => along(leg.top, leg, z)) + LOOSE;

    this.spots.forEach((s, n) => {
      const posed = this.posed(s, m);
      const save = (p: Vector3) => {
        p.applyMatrix4(m.invert()).toArray(shapes[s.mesh], s.i * 3);
      };
      if (s.shorts) {
        // 安全褲跟著腿走；鼓起來的地方壓到貼著腿，不要頂到裙子外面
        if (posed.z > from - 0.05) posed.y = Math.min(posed.y, cover(posed.x, posed.z) - LOOSE);
        posed.x = clamp(posed.x, edges.R + LOOSE, edges.L - LOOSE);
        save(posed);
        return;
      }
      // 從腰往外走到蓋住腿的那一塊的邊（圓角的長方形），再往下垂
      const [sin, cos] = [Math.sin(s.turn), Math.cos(s.turn)];
      const corner = (sin ** 6 + cos ** 6) ** (1 / 6);
      const [nx, nz] = [sin / corner, cos / corner];
      const x = lerp(waist.x, nx > 0 ? edges.L : edges.R, Math.abs(nx));
      const knees = over(x, (leg) => leg.knee) + LOOSE;
      const aside = smoothstep(Math.abs(x - waist.x), ...TUBE);
      const front = lerp(Math.min(knees, inFront), knees, aside);
      const z = from + nz * (nz > 0 ? front - from : from - back);
      const rim = new Vector3(x, cover(x, z), z);
      if (nz < 0) rim.y = lerp(cover(x, from), seat.y + 0.1, -nz);
      const start = new Vector3(
        waist.x + sin * waist.half,
        waist.y,
        from + cos * (cos > 0 ? waist.front - from : from - waist.back),
      );
      const flat = start.distanceTo(rim);
      // 椅面前緣以外垂到大腿底下，以內落在椅面上
      const off = seat.frame ? 1 : smoothstep(z, seat.edge - 0.01, seat.edge + 0.03);
      const hem = seat.frame
        ? this.rideHem(
            rim,
            flat,
            seat,
            both(x, (leg) => along(leg.bottom, leg, z)),
            waist.x,
            Math.max(-nz, 0),
          )
        : lerp(
            seat.y + ON_SEAT,
            both(x, (leg) => leg.hem) -
              Math.max(0, this.length - flat - rim.y + both(x, (leg) => leg.hem)),
            off,
          );
      const toe = seat.frame ? 0 : both(x, (leg) => Math.max(0, leg.toe - leg.knee));
      const path = flat + rim.y - hem;
      const out = new Vector3(nx, 0, nz).normalize();
      const point = (a: number): Vector3 => {
        if (a >= flat) {
          const fall = Math.min((a - flat) / (path - flat), 1);
          const p = rim.clone().addScaledVector(out, 0.03 * fall * (1 - off));
          p.z += toe * fall * Math.max(nz, 0) * off;
          p.y = lerp(rim.y, hem, fall);
          return p;
        }
        const p = start.clone().lerp(rim, Math.max(a, 0) / flat);
        if (p.z > from) p.y = Math.max(p.y, cover(p.x, p.z));
        return p;
      };
      const a = s.down * path;
      const near = Math.min(SOFT, a, path - a);
      const q = new Vector3();
      for (const step of [-1, -0.5, 0, 0.5, 1]) q.addScaledVector(point(a + step * near), 0.2);
      const free = smoothstep(s.down, 0, 0.2);
      posed.lerp(q, free);
      // 起伏：腰和垂下來的地方往外，蓋在腿上的地方往上
      const level = smoothstep(a, 0, flat * 0.4) * (1 - smoothstep(a, flat - SOFT, flat + SOFT));
      const normal = out
        .multiplyScalar(1 - level)
        .setY(level)
        .normalize();
      const relief = clamp(this.bumps[n] * 0.35, -RELIEF / 2, RELIEF) * free;
      save(posed.addScaledVector(normal, relief));
    });
    return shapes;
  }

  /** 騎車時裙襬垂到多低：蓋過大腿底下，不碰踏板；中間不穿過車架，後面不掃到輪子 */
  private rideHem(
    rim: Vector3,
    flat: number,
    seat: Seat,
    under: number,
    middle: number,
    behind: number,
  ): number {
    const hidden = seat.y - Math.max(0, rim.z - seat.edge) * PEEK;
    const natural = rim.y - Math.max(0, this.length - flat);
    const low = Math.max(
      Math.min(natural, under - COVER, hidden),
      seat.y - lerp(RIDE_DROP, BACK_DROP, behind),
    );
    const free = smoothstep(Math.abs(rim.x - middle), ...TUBE);
    const block = rim.z > seat.edge ? frameTop(seat.frame!, rim.z) + LOOSE : seat.y + LOOSE;
    return Math.min(Math.max(low, lerp(block, low, free)), rim.y - 0.01);
  }

  private posed(at: { mesh: number; i: number }, m: Matrix4): Vector3 {
    const { stand, poser } = this.parts[at.mesh];
    return new Vector3().fromBufferAttribute(stand, at.i).applyMatrix4(poser.matrix(at.i, m));
  }

  /** 要重新擺的頂點：腰以下、不是袖子 */
  private findSpots(): Spot[] {
    const found: (Omit<Spot, 'down'> & { drop: number })[] = [];
    const p = new Vector3();
    this.parts.forEach(({ mesh, stand, poser }, n) => {
      const { bones, boneInverses } = mesh.skeleton;
      const inverse = boneInverses[bones.findIndex((b) => b.name === 'Hips')];
      const hips = new Vector3().setFromMatrixPosition(inverse.clone().invert());
      // 模型壓縮過，頂點不是公尺：骨架的反矩陣裡帶著換回公尺的倍數
      const metre = new Vector3().setFromMatrixScale(inverse).y;
      for (let i = 0; i < stand.count; i++) {
        p.fromBufferAttribute(stand, i).applyMatrix4(mesh.bindMatrix).sub(hips);
        const { x, y, z } = p.multiplyScalar(metre);
        if (y > WAIST + RING || /Arm|Hand|Shoulder/.test(poser.main(i))) continue;
        const shorts = isShorts(mesh, i);
        if (!shorts && y > WAIST - RING) this.ring.push({ mesh: n, i });
        if (y >= WAIST) continue;
        const [turn, far] = [Math.atan2(x, z), Math.hypot(x, z)];
        found.push({ mesh: n, i, drop: WAIST - y, turn, far, shorts });
      }
    });
    this.length = Math.max(0, ...found.filter((f) => !f.shorts).map((f) => f.drop));
    return found.map(({ drop, ...spot }) => ({ ...spot, down: drop / this.length }));
  }
}
