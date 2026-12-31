import {
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  RepeatWrapping,
  type SkinnedMesh,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Pattern } from '../../../core/site/rider-kit';
import { drawPattern, TILE } from '../looks/pattern';

/**
 * 把花紋鋪到衣服上。交接來的衣服沒有 UV，第一次穿上有花紋的那件時才算：
 * 每一片看它在身體的哪一段（身體、袖子、褲管），像捲紙筒一樣把那一段攤平，
 * 繞一圈剛好放得下整數塊布，接縫才對得起來。
 */

/** 一塊布多寬（公尺，小孩的身體；大人照身高放大） */
const CLOTH = 0.085;

/** 裙子：不分左右腿，整圈一起捲 */
const SKIRT = /^(Top_|Bottom_(Pleat|Long|Tier|Tutu))/;

/** 捲的軸：從哪個關節到哪個關節（沒寫 to 就是直直往上） */
interface Roll {
  readonly from: Vector3;
  readonly axis: Vector3;
  /** 角度從哪個方向開始量（人的正面）、和它垂直的另一個方向 */
  readonly front: Vector3;
  readonly side: Vector3;
}

export function layCloth(mesh: SkinnedMesh, piece: string, size: number): void {
  if (mesh.geometry.getAttribute('uv')) return;
  const g: BufferGeometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const { bones, boneInverses } = mesh.skeleton;
  const joint = (name: string) => {
    const i = bones.findIndex((b) => b.name === name);
    return new Vector3().setFromMatrixPosition(boneInverses[i].clone().invert());
  };
  const roll = (from: Vector3, to: Vector3): Roll => {
    const axis = to.clone().sub(from).normalize();
    const front = new Vector3(0, 0, 1);
    front.addScaledVector(axis, -front.dot(axis)).normalize();
    return { from, axis, front, side: new Vector3().crossVectors(axis, front) };
  };
  const up = (at: Vector3) => roll(at, at.clone().add(new Vector3(0, 1, 0)));
  const hips = joint('Hips').setX(0);
  const rolls: Record<string, Roll> = { body: up(hips.clone().setY(0)) };
  for (const s of ['L', 'R']) {
    rolls[`arm${s}`] = roll(joint(`Hand${s}`), joint(`UpperArm${s}`));
    rolls[`leg${s}`] = up(joint(`UpperLeg${s}`).setY(0));
  }
  const skirt = SKIRT.test(piece);
  const zoneOf = (bone: string, x: number): string => {
    const arm = /^(UpperArm|LowerArm|Hand)([LR])$/.exec(bone);
    if (arm) return `arm${arm[2]}`;
    return skirt ? 'body' : `leg${x > 0 ? 'L' : 'R'}`;
  };

  const pos = g.getAttribute('position');
  const index = g.getAttribute('skinIndex');
  const weight = g.getAttribute('skinWeight');
  const count = pos.count;
  /** 每個角在那一段身體上的位置：左右、前後、沿著軸多高 */
  const x = new Float32Array(count);
  const z = new Float32Array(count);
  const along = new Float32Array(count);
  const zones: string[] = [];
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const d = new Vector3();
  for (let i = 0; i < count; i += 3) {
    const votes = new Map<number, number>();
    for (let k = 0; k < 3; k++) {
      p[k].fromBufferAttribute(pos, i + k).applyMatrix4(mesh.bindMatrix);
      for (let j = 0; j < 4; j++) {
        const b = index.getComponent(i + k, j);
        votes.set(b, (votes.get(b) ?? 0) + weight.getComponent(i + k, j));
      }
    }
    const main = [...votes].sort((a, b) => b[1] - a[1])[0][0];
    const zone = zoneOf(bones[main].name, p[0].x + p[1].x + p[2].x);
    zones.push(zone);
    const { from, axis, front, side } = rolls[zone];
    for (let k = 0; k < 3; k++) {
      d.copy(p[k]).sub(from);
      along[i + k] = d.dot(axis);
      x[i + k] = d.dot(side);
      z[i + k] = d.dot(front);
    }
  }
  // 模型壓縮過，頂點不是公尺：骨架的反矩陣裡帶著換回公尺的倍數
  const metre = new Vector3().setFromMatrixScale(boneInverses[0]).y;
  const cloth = (CLOTH * size) / metre;
  const uv = new Float32Array(count * 2);
  for (const zone of new Set(zones)) {
    const corners = zones.flatMap((name, i) =>
      name === zone ? [i * 3, i * 3 + 1, i * 3 + 2] : [],
    );
    const tube = new Tube(corners, x, z, along);
    const repeats = Math.max(2, Math.round(tube.girth / cloth));
    corners.forEach((i, n) => {
      let u = tube.around(x[i], z[i], along[i]);
      // 同一片跨過背後的接縫：另外兩個角跟著第一個角走，才不會整圈倒著捲回來
      const first = uv[corners[n - (n % 3)] * 2] / repeats;
      if (n % 3) u += Math.round(first - u);
      uv[i * 2] = u * repeats;
      uv[i * 2 + 1] = along[i] / cloth;
    });
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  mesh.geometry = g;
}

/** 一段身體切成幾節量粗細 */
const RINGS = 10;
/** 橢圓的一圈切成幾段量長度 */
const STEPS = 64;

/**
 * 一段身體當成一根扁扁的管子（身體左右寬、前後薄）：每一節量出中心和半徑，
 * 再算某個點在這一圈的幾分之幾。照弧長算、不是照角度，正面和側面的花才會一樣大
 */
class Tube {
  /** 一圈多長 */
  readonly girth: number;
  private readonly low: number;
  private readonly step: number;
  /** 每一節的中心 x、z 和半徑 x、z */
  private readonly rings: number[][];
  /** 從正面轉到第 i 段，走了一圈的幾分之幾 */
  private readonly arc = new Float32Array(STEPS + 1);

  constructor(corners: readonly number[], x: Float32Array, z: Float32Array, y: Float32Array) {
    let low = Infinity;
    let high = -Infinity;
    for (const i of corners) {
      low = Math.min(low, y[i]);
      high = Math.max(high, y[i]);
    }
    this.low = low;
    this.step = (high - low) / (RINGS - 1) || 1;
    const box = Array.from({ length: RINGS }, () => [Infinity, -Infinity, Infinity, -Infinity]);
    for (const i of corners) {
      const at = (y[i] - low) / this.step;
      // 上下兩節都算進去，頂點稀疏的地方才不會有一節是空的
      for (const r of [Math.floor(at), Math.ceil(at)]) {
        const b = box[Math.min(r, RINGS - 1)];
        b[0] = Math.min(b[0], x[i]);
        b[1] = Math.max(b[1], x[i]);
        b[2] = Math.min(b[2], z[i]);
        b[3] = Math.max(b[3], z[i]);
      }
    }
    const full = box.filter((b) => b[1] > b[0] && b[3] > b[2]);
    this.rings = box.map((b) => {
      const [x0, x1, z0, z1] = b[1] > b[0] && b[3] > b[2] ? b : (full[0] ?? [-1, 1, -1, 1]);
      return [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2];
    });
    const mean = (k: number) => this.rings.reduce((sum, r) => sum + r[k], 0) / RINGS;
    const [a, b] = [mean(2), mean(3)];
    for (let i = 1; i <= STEPS; i++) {
      const t = ((i - 0.5) / STEPS) * Math.PI * 2;
      this.arc[i] = this.arc[i - 1] + Math.hypot(Math.cos(t) * a, Math.sin(t) * b);
    }
    const total = this.arc[STEPS];
    for (let i = 1; i <= STEPS; i++) this.arc[i] /= total;
    this.girth = (total / STEPS) * Math.PI * 2;
  }

  /** 正面是 0，往旁邊繞一圈回來是 1 */
  around(x: number, z: number, y: number): number {
    const at = (y - this.low) / this.step;
    const i = Math.min(Math.floor(at), RINGS - 2);
    const [cx, cz, a, b] = this.rings[i].map((v, k) => v + (this.rings[i + 1][k] - v) * (at - i));
    const t = Math.atan2((x - cx) / a, (z - cz) / b) / (Math.PI * 2);
    const s = (t < 0 ? t + 1 : t) * STEPS;
    const n = Math.min(Math.floor(s), STEPS - 1);
    return this.arc[n] + (this.arc[n + 1] - this.arc[n]) * (s - n);
  }
}

/** 花布：一塊小貼圖，換花紋、換顏色就在同一塊上重畫 */
export class Cloth {
  private readonly canvas = document.createElement('canvas');
  readonly texture: CanvasTexture;
  private drawn = '';

  constructor() {
    this.canvas.width = this.canvas.height = TILE;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.wrapS = this.texture.wrapT = RepeatWrapping;
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  draw(pattern: Pattern, color: string): void {
    const key = `${pattern}.${color}`;
    if (key === this.drawn) return;
    this.drawn = key;
    drawPattern(this.canvas.getContext('2d')!, pattern, color);
    this.texture.needsUpdate = true;
  }
}
