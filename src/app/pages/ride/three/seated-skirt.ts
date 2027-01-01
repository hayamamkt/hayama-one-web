import { type BufferAttribute, type Object3D, type SkinnedMesh } from 'three';
import { BufferAttribute as Attribute, Color, MathUtils, Matrix4, Vector3 } from 'three';

/** 裙子和下襬蓋住腿的上衣：坐下時要重新擺 */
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
const LOOSE = 0.026;
const ON_SEAT = 0.005;
/** 前面的裙襬要垂到大腿底下再低這麼多 */
const COVER = 0.02;
/** 膝蓋伸出椅面越遠，裙襬要垂得越低，從地面往上看才看不進去（約 25 度） */
const PEEK = 0.47;
/** 裙褶、裡層外層的起伏留多少（公尺） */
const RELIEF = 0.018;
/** 轉彎的地方前後這麼長一段取平均，折得圓一點（公尺） */
const SOFT = 0.04;
/** 腿分幾節量 */
const SLICES = 8;
/** 裙子一圈、由上到下各分幾格，量平均有多寬 */
const TURNS = 9;
const ROWS = 9;

/** 長椅：椅面多高、前緣在人前面多遠（騎士自己的座標，公尺） */
export interface Seat {
  readonly y: number;
  readonly edge: number;
}

/** 坐著的兩條腿有多大 */
interface Lap {
  /** 大腿從根部到膝蓋，每一節最高、最低的地方 */
  readonly top: readonly number[];
  readonly bottom: readonly number[];
  readonly from: number;
  readonly knee: number;
  readonly half: number;
  /** 前面的裙襬垂到多低、那裡的腳伸到多前面 */
  readonly hem: number;
  readonly toe: number;
}

const { clamp, lerp, smoothstep } = MathUtils;

/** 坐著時每個頂點從模型座標到騎士座標的矩陣 */
function skinMatrix(mesh: SkinnedMesh, toBody: Matrix4, i: number, out: Matrix4): Matrix4 {
  const { bones, boneInverses } = mesh.skeleton;
  const index = mesh.geometry.getAttribute('skinIndex');
  const weight = mesh.geometry.getAttribute('skinWeight');
  const one = new Matrix4();
  out.elements.fill(0);
  let total = 0;
  for (let j = 0; j < 4; j++) {
    const w = weight.getComponent(i, j);
    if (!w) continue;
    const b = index.getComponent(i, j);
    one.multiplyMatrices(toBody, bones[b].matrixWorld).multiply(boneInverses[b]);
    for (let e = 0; e < 16; e++) out.elements[e] += one.elements[e] * w;
    total += w;
  }
  return out.multiplyScalar(1 / (total || 1)).multiply(mesh.bindMatrix);
}

/** 這個頂點是不是裙子裡的安全褲 */
function isShorts(mesh: SkinnedMesh, i: number): boolean {
  const tint = mesh.geometry.getAttribute('color');
  return !!tint && SHORTS.includes(new Color().fromBufferAttribute(tint, i).getHexString());
}

/** 這個頂點最聽哪根骨頭的 */
function mainBone(mesh: SkinnedMesh, i: number): string {
  const index = mesh.geometry.getAttribute('skinIndex');
  const weight = mesh.geometry.getAttribute('skinWeight');
  let best = 0;
  for (let j = 1; j < 4; j++)
    if (weight.getComponent(i, j) > weight.getComponent(i, best)) best = j;
  return mesh.skeleton.bones[index.getComponent(i, best)].name;
}

/** 量坐著的兩條腿（皮膚、襪子和鞋子的網格）：體型調過、穿長靴都對 */
function measureLap(
  legs: readonly SkinnedMesh[],
  toBody: Matrix4,
  hip: Vector3,
  knee: Vector3,
  seat: Seat,
): Lap {
  const thigh: Vector3[] = [];
  const shin: Vector3[] = [];
  const m = new Matrix4();
  for (const mesh of legs) {
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const bone = mainBone(mesh, i);
      if (!/^(UpperLeg|LowerLeg|Foot)/.test(bone)) continue;
      const p = new Vector3().fromBufferAttribute(pos, i);
      p.applyMatrix4(skinMatrix(mesh, toBody, i, m));
      (bone.startsWith('UpperLeg') || (bone.startsWith('LowerLeg') && p.y > knee.y - 0.03)
        ? thigh
        : shin
      ).push(p);
    }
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
  const inside = [...thigh, ...shin.filter((p) => p.y > hem - 0.01)];
  return {
    top: slices.map((ys) => Math.max(knee.y, ...ys)),
    bottom,
    from,
    knee: end,
    toe: Math.max(...inside.map((p) => p.z)),
    hem,
    half: Math.max(...inside.map((p) => Math.abs(p.x))),
  };
}

const along = (values: readonly number[], t: number): number => {
  const at = clamp(t * SLICES - 0.5, 0, SLICES - 1);
  const k = Math.min(Math.floor(at), SLICES - 2);
  return lerp(values[k], values[k + 1], at - k);
};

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
  /** 照骨頭擺出來的樣子，和那個矩陣的反矩陣 */
  readonly posed: Vector3;
  readonly back: Matrix4;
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

  /** 這一點凸出來多少（1 是平均） */
  bump(s: Spot): number {
    let sum = 0;
    let all = 0;
    this.each(s, (cell, w) => {
      if (!this.count[cell]) return;
      sum += (this.sum[cell] / this.count[cell]) * w;
      all += w;
    });
    return all && sum ? s.far / (sum / all) : 1;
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

/**
 * 坐下來的裙子：像一塊布蓋在腿上。從腰往外攤平，蓋過大腿，到膝蓋前面、兩側和背後再垂下去，
 * 兩側和背後落在椅面上。坐好的樣子只算一次，坐下和起身時在兩個樣子之間慢慢換，不用每一格算布料。
 * 站著的模型、骨頭的權重都不動；換回站著的樣子就是原本那份頂點。
 */
export class SeatedSkirt {
  private readonly parts: {
    mesh: SkinnedMesh;
    stand: SkinnedMesh['geometry']['attributes'][string];
    from: Float32Array;
    to: Float32Array;
    now: BufferAttribute;
  }[];
  private k = 0;

  /** 建的時候骨頭要已經擺成坐好的姿勢 */
  constructor(
    meshes: readonly SkinnedMesh[],
    legs: readonly SkinnedMesh[],
    root: Object3D,
    seat: Seat,
  ) {
    this.parts = meshes.map((mesh) => {
      const stand = mesh.geometry.getAttribute('position');
      const from = new Float32Array(stand.count * 3);
      for (let i = 0; i < stand.count; i++)
        from.set([stand.getX(i), stand.getY(i), stand.getZ(i)], i * 3);
      return { mesh, stand, from, to: from.slice(), now: new Attribute(from.slice(), 3) };
    });
    root.updateMatrixWorld(true);
    this.drape(legs, root, seat);
  }

  /** 坐下的程度：0 是站著、1 是坐好 */
  set(k: number): void {
    if (k === this.k) return;
    this.k = k;
    for (const { mesh, stand, from, to, now } of this.parts) {
      mesh.geometry.setAttribute('position', k ? now : stand);
      if (!k) continue;
      const out = now.array as Float32Array;
      for (let i = 0; i < out.length; i++) out[i] = from[i] + (to[i] - from[i]) * k;
      now.needsUpdate = true;
    }
  }

  private drape(legs: readonly SkinnedMesh[], root: Object3D, seat: Seat): void {
    const toBody = root.matrixWorld.clone().invert();
    const at = (name: string) =>
      root.getObjectByName(name)!.getWorldPosition(new Vector3()).applyMatrix4(toBody);
    const lap = measureLap(legs, toBody, at('UpperLegL'), at('LowerLegL'), seat);
    const spots = this.spots(toBody);
    if (!spots.length) return;
    const girth = new Girth(spots.filter((s) => !s.shorts));

    // 腰那一圈坐下來以後在哪裡
    const ring = this.ring;
    const waist = {
      y: ring.reduce((sum, p) => sum + p.y, 0) / ring.length,
      half: Math.max(...ring.map((p) => Math.abs(p.x))),
      front: Math.max(...ring.map((p) => p.z)),
      back: Math.min(...ring.map((p) => p.z)),
    };
    const half = Math.max(lap.half, waist.half) + LOOSE;
    const front = lap.knee + LOOSE;
    const back = waist.back - LOOSE;
    const long = this.length;
    const reach = Math.max(0, lap.toe - lap.knee);

    for (const s of spots) {
      if (s.shorts) {
        // 安全褲跟著腿走；鼓起來的地方壓到貼著腿，不要頂到裙子外面
        const top = along(lap.top, (s.posed.z - lap.from) / (lap.knee - lap.from));
        const goal = s.posed.clone();
        if (goal.z > waist.back / 2) goal.y = Math.min(goal.y, top);
        goal.applyMatrix4(s.back).toArray(this.parts[s.mesh].to, s.i * 3);
        continue;
      }
      // 從腰往外走到蓋住腿的那一塊的邊（圓角的長方形），再往下垂
      const [sin, cos] = [Math.sin(s.turn), Math.cos(s.turn)];
      const corner = (sin ** 6 + cos ** 6) ** (1 / 6);
      const [nx, nz] = [sin / corner, cos / corner];
      const z = lap.from + nz * (nz > 0 ? front - lap.from : lap.from - back);
      const rim = new Vector3(nx * half, 0, z);
      const t = (at: number) => (at - lap.from) / (lap.knee - lap.from);
      const cover = (at: number) => along(lap.top, t(at)) + LOOSE;
      rim.y = nz > 0 ? cover(z) : lerp(cover(lap.from), seat.y + 0.1, -nz);
      const start = new Vector3(
        sin * waist.half,
        waist.y,
        lap.from + cos * (cos > 0 ? waist.front - lap.from : lap.from - waist.back),
      );
      const flat = start.distanceTo(rim);
      // 椅面前緣以外垂到大腿底下，以內落在椅面上
      const off = smoothstep(z, seat.edge - 0.01, seat.edge + 0.03);
      const spare = Math.max(0, long - flat - (rim.y - lap.hem));
      const hem = lerp(seat.y + ON_SEAT, lap.hem - spare, off);
      const path = flat + rim.y - hem;
      const bump = girth.bump(s) - 1;
      const out = new Vector3(nx, 0, nz).normalize();
      const point = (a: number): Vector3 => {
        if (a >= flat) {
          const fall = Math.min((a - flat) / (path - flat), 1);
          const p = rim.clone().addScaledVector(out, 0.03 * fall * (1 - off));
          p.z += reach * fall * Math.max(nz, 0) * off;
          p.y = lerp(rim.y, hem, fall);
          return p;
        }
        const p = start.clone().lerp(rim, Math.max(a, 0) / flat);
        if (p.z > lap.from) p.y = Math.max(p.y, cover(p.z));
        return p;
      };
      const a = s.down * path;
      const near = Math.min(SOFT, a, path - a);
      const q = new Vector3();
      for (const step of [-1, -0.5, 0, 0.5, 1]) q.addScaledVector(point(a + step * near), 0.2);
      const free = smoothstep(s.down, 0, 0.2);
      const goal = s.posed.clone().lerp(q, free);
      // 起伏：腰和垂下來的地方往外，蓋在腿上的地方往上
      const level = smoothstep(a, 0, flat * 0.4) * (1 - smoothstep(a, flat - SOFT, flat + SOFT));
      const normal = out
        .multiplyScalar(1 - level)
        .setY(level)
        .normalize();
      const relief = clamp(bump * 0.35, -RELIEF / 2, RELIEF) * free;
      goal.addScaledVector(normal, relief);
      goal.applyMatrix4(s.back).toArray(this.parts[s.mesh].to, s.i * 3);
    }
  }

  /** 腰到裙襬多長（公尺） */
  private length = 0;
  /** 腰那一圈，擺成坐姿以後在哪裡 */
  private ring: Vector3[] = [];

  /** 要重新擺的頂點：腰以下、不是袖子 */
  private spots(toBody: Matrix4): Spot[] {
    const found: {
      mesh: number;
      i: number;
      drop: number;
      x: number;
      z: number;
      shorts: boolean;
    }[] = [];
    const p = new Vector3();
    this.parts.forEach(({ mesh, stand }, n) => {
      const { bones, boneInverses } = mesh.skeleton;
      const inverse = boneInverses[bones.findIndex((b) => b.name === 'Hips')];
      const hips = new Vector3().setFromMatrixPosition(inverse.clone().invert());
      // 模型壓縮過，頂點不是公尺：骨架的反矩陣裡帶著換回公尺的倍數
      const metre = new Vector3().setFromMatrixScale(inverse).y;
      for (let i = 0; i < stand.count; i++) {
        p.fromBufferAttribute(stand, i).applyMatrix4(mesh.bindMatrix).sub(hips);
        p.multiplyScalar(metre);
        if (p.y > WAIST + RING || /Arm|Hand|Shoulder/.test(mainBone(mesh, i))) continue;
        const { x, y, z } = p;
        const shorts = isShorts(mesh, i);
        if (y < WAIST) found.push({ mesh: n, i, drop: WAIST - y, x, z, shorts });
        if (shorts || y < WAIST - RING) continue;
        p.fromBufferAttribute(stand, i).applyMatrix4(skinMatrix(mesh, toBody, i, new Matrix4()));
        this.ring.push(p.clone());
      }
    });
    this.length = Math.max(0, ...found.filter((f) => !f.shorts).map((f) => f.drop));
    return found.map(({ mesh, i, drop, x, z, shorts }) => {
      const m = skinMatrix(this.parts[mesh].mesh, toBody, i, new Matrix4());
      return {
        mesh,
        i,
        down: drop / this.length,
        turn: Math.atan2(x, z),
        far: Math.hypot(x, z),
        shorts,
        posed: new Vector3().fromBufferAttribute(this.parts[mesh].stand, i).applyMatrix4(m),
        back: m.invert(),
      };
    });
  }
}
