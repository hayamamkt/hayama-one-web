import {
  Box3,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 向日葵換新模型：兩圈尖尖的黃花瓣、中間是有種子紋的深褐色花盤、直直的綠莖、四片互生的心形大葉子。
 * 島（Blender 蓋的）裡的向日葵是莖 sunflower_<n>＋花盤 sunflower_<n>_head（莖的子物件），
 * 這裡只換網格、不動物件：名字、位置、花盤的朝向都留著，風（wind.ts）照樣讓莖擺、花盤點頭，拍照也照樣認得出是向日葵。
 *
 * 大小照舊的量：花盤朝自己的 +z，舊花瓣最外圈多大，新的就多大；莖從原點長到花盤背後。
 * 每朵用自己的編號當亂數種子，花瓣的歪斜、葉子的方向每朵不一樣，但每次載入都一樣。
 * 在 Look.adopt 之前叫：材質交給 Look 整理（兩面都畫、陰影）
 */
const COLOR = {
  petal: '#FFBE22',
  petalBase: '#E8920F',
  petalTip: '#FFD444',
  stem: '#4F8F3A',
  leaf: '#4E8B3A',
  leafVein: '#79B35C',
  calyx: '#5C9A44',
};
/** 花盤佔整朵花的多少（半徑比） */
const DISC = 0.44;
const PETALS = 17;

const SUNFLOWER = /^sunflower_\d+$/;

export function growSunflowers(root: Object3D): void {
  const stems: Object3D[] = [];
  root.traverse((o) => {
    if (SUNFLOWER.test(o.name)) stems.push(o);
  });
  if (!stems.length) return;
  const kit = new Kit();
  for (const stem of stems) {
    const head = root.getObjectByName(`${stem.name}_head`);
    if (head?.parent !== stem) continue;
    grow(stem, head, kit, Number(stem.name.slice('sunflower_'.length)));
  }
}

/** 所有向日葵共用的材質（名字照舊：sunflower_petal、花盤的顏色） */
class Kit {
  readonly petal = material('sunflower_petal', { side: DoubleSide, roughness: 0.6 });
  readonly disc = material('r_6B3F1F', { map: seedTexture(), roughness: 0.95 });
  readonly green = material('r_4F9447', { side: DoubleSide, roughness: 0.75 });
}

function material(
  name: string,
  opts: ConstructorParameters<typeof MeshStandardMaterial>[0],
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, ...opts });
  m.name = name;
  return m;
}

function grow(stem: Object3D, head: Object3D, kit: Kit, seed: number): void {
  const rand = rng(seed * 7919 + 17);
  const radius = petalRadius(head);
  // 拿掉舊的網格（物件底下的群組），花盤要留著當莖的第一個子物件：wind.ts 靠它點頭
  for (const o of [...head.children]) head.remove(o);
  for (const o of [...stem.children]) if (o !== head) stem.remove(o);

  head.add(
    new Mesh(petals(radius, rand), kit.petal),
    new Mesh(disc(radius * DISC), kit.disc),
    new Mesh(calyx(radius * DISC), kit.green),
  );
  // 莖接在花盤背後偏下
  head.updateMatrix();
  const neck = new Vector3(0, -radius * 0.12, -radius * 0.1).applyMatrix4(head.matrix);
  stem.add(
    new Mesh(
      mergeGeometries([stalk(neck, radius, rand), ...leaves(neck, radius, rand)]),
      kit.green,
    ),
  );
}

/** 舊花瓣最外圈的半徑（花盤自己的座標）；量不到就用 0.44 */
function petalRadius(head: Object3D): number {
  head.updateMatrixWorld(true);
  const inv = new Matrix4().copy(head.matrixWorld).invert();
  const box = new Box3();
  head.traverse((o) => {
    if (o instanceof Mesh)
      box.union(
        new Box3()
          .setFromBufferAttribute(o.geometry.attributes['position'])
          .applyMatrix4(new Matrix4().multiplyMatrices(inv, o.matrixWorld)),
      );
  });
  const r = box.isEmpty() ? 0 : (box.max.x - box.min.x) / 2;
  return r > 0.05 ? r : 0.44;
}

// ———— 花 ————

/** 兩圈花瓣：後面一圈長一點、深一點，前面一圈錯開半格。尖尖的、微微往前捧 */
function petals(radius: number, rand: () => number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const base = radius * DISC * 0.85;
  for (const [ring, length, z, shade] of [
    [0, radius - base, -0.035 * radius, 0.86],
    [1, (radius - base) * 0.88, -0.005 * radius, 1],
  ] as const) {
    for (let k = 0; k < PETALS; k++) {
      const a = (2 * Math.PI * (k + ring * 0.5)) / PETALS + (rand() - 0.5) * 0.12;
      const len = length * (0.9 + rand() * 0.18);
      const g = petal(len, len * 0.3, shade, (rand() - 0.5) * 0.5);
      g.applyMatrix4(
        new Matrix4()
          .makeRotationZ(a - Math.PI / 2)
          .setPosition(Math.cos(a) * base, Math.sin(a) * base, z),
      );
      parts.push(g);
    }
  }
  return mergeGeometries(parts);
}

/**
 * 一片花瓣：從原點往 +y 長，最寬在三分之一處、尾端尖。
 * 兩側往前（+z）翹一點像小湯匙，尖端再往前彎；twist 讓每片有點歪，看起來不像印章
 */
function petal(length: number, width: number, shade: number, twist: number): BufferGeometry {
  const rows = 6;
  const cols = 2; // 每邊兩格：中間一條、邊上一條
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color();
  const [baseC, midC, tipC] = [COLOR.petalBase, COLOR.petal, COLOR.petalTip].map(
    (h) => new Color(h),
  );
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const w = width * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.9) * (i === rows ? 0 : 1);
    for (let j = -cols; j <= cols; j++) {
      const u = j / cols;
      const x = u * w * 0.5;
      const z = u * u * w * 0.35 + v * v * length * 0.18 + twist * u * w * v;
      pos.push(x, v * length, z);
      if (v < 0.5) c.copy(baseC).lerp(midC, v * 2);
      else c.copy(midC).lerp(tipC, (v - 0.5) * 2);
      c.multiplyScalar(shade * (1 - 0.08 * (1 - Math.abs(u))));
      col.push(c.r, c.g, c.b);
    }
  }
  return grid(pos, col, rows, cols * 2);
}

/** 花盤：扁扁的圓頂，種子紋是貼圖（正面朝 +z） */
function disc(r: number): BufferGeometry {
  const g = new SphereGeometry(1, 28, 10);
  g.scale(r, r, r * 0.3);
  const p = g.attributes['position'];
  const uv = g.attributes['uv'];
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, p.getX(i) / (2 * r) + 0.5, p.getY(i) / (2 * r) + 0.5);
  return g;
}

/** 花盤背後的綠色花托：花側面、背面看過去才不會是空的 */
function calyx(r: number): BufferGeometry {
  const g = new SphereGeometry(1, 16, 8);
  g.scale(r * 1.05, r * 1.05, r * 0.45);
  g.translate(0, 0, -r * 0.3);
  return paint(g, COLOR.calyx);
}

/** 種子紋：中間偏綠的深色，外面一顆顆照向日葵真正的排法（黃金角）排的種子，最外圈一道深褐色 */
function seedTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const mid = size / 2;
  const grad = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
  grad.addColorStop(0, '#3E3A18');
  grad.addColorStop(0.3, '#2E1F0E');
  grad.addColorStop(0.8, '#4A2B13');
  grad.addColorStop(1, '#5E3818');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let n = 1; n < 520; n++) {
    const d = Math.sqrt(n / 520) * mid * 0.96;
    const a = n * golden;
    const t = d / mid;
    ctx.fillStyle = t < 0.3 ? '#4B4A22' : t < 0.85 ? '#24160A' : '#3A220F';
    ctx.beginPath();
    ctx.arc(mid + Math.cos(a) * d, mid + Math.sin(a) * d, 1.6 + t * 2.2, 0, 2 * Math.PI);
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

// ———— 莖和葉子 ————

/** 莖：從地面直直長到花盤背後，上面細一點，接近花的地方往前彎 */
function stalk(neck: Vector3, radius: number, rand: () => number): BufferGeometry {
  const lean = new Vector3((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.04);
  const curve = new CatmullRomCurve3([
    new Vector3(0, -0.05, 0),
    new Vector3(neck.x * 0.4, neck.y * 0.45, neck.z * 0.3).add(lean),
    new Vector3(neck.x * 0.85, neck.y * 0.88, neck.z * 0.6),
    neck,
  ]);
  const segments = 16;
  const radial = 7;
  const r0 = radius * 0.08;
  const g = new TubeGeometry(curve, segments, r0, radial, false);
  // 越上面越細（TubeGeometry 的半徑是固定的，一圈一圈縮）
  const p = g.attributes['position'];
  const center = new Vector3();
  const v = new Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, center);
    const taper = 1 - 0.35 * (i / segments);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(center).multiplyScalar(taper).add(center);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return paint(g, COLOR.stem);
}

/** 四片葉子，一左一右互生往上，越上面越小；每片有一小段葉柄 */
function leaves(neck: Vector3, radius: number, rand: () => number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const turn = rand() * Math.PI * 2;
  for (let k = 0; k < 4; k++) {
    const f = 0.28 + k * 0.15 + (rand() - 0.5) * 0.04;
    const at = new Vector3(neck.x * f, neck.y * f, neck.z * f * 0.7);
    const yaw = turn + k * Math.PI + (rand() - 0.5) * 0.7;
    const size = radius * (1.05 - k * 0.12) * (0.92 + rand() * 0.16);
    const stalkLen = size * 0.22;
    const pitch = 0.35 + rand() * 0.25; // 葉柄往上翹
    const leaf = leafShape(size, 0.25 + rand() * 0.15);
    const petiole = new TubeGeometry(
      new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(stalkLen, stalkLen * 0.35, 0)]),
      2,
      radius * 0.025,
      4,
      false,
    );
    petiole.deleteAttribute('uv');
    paint(petiole, COLOR.stem);
    leaf.translate(stalkLen, stalkLen * 0.35, 0);
    const place = new Matrix4()
      .makeRotationY(yaw)
      .multiply(new Matrix4().makeRotationZ(pitch * 0.4))
      .setPosition(at);
    for (const g of [leaf, petiole]) out.push(g.applyMatrix4(place));
  }
  return out;
}

/**
 * 一片心形葉：沿 +x 長，葉基兩邊的「耳朵」往後包住葉柄，尾端尖。
 * 中間的葉脈是一條摺線（兩半往上翹），整片往下垂；邊緣有小鋸齒
 */
function leafShape(length: number, droop: number): BufferGeometry {
  const rows = 10;
  const cols = 3;
  const pos: number[] = [];
  const col: number[] = [];
  const edge = new Color(COLOR.leaf).multiplyScalar(0.85);
  const vein = new Color(COLOR.leafVein);
  const c = new Color();
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const serrate = i % 2 ? 0.93 : 1;
    const w =
      length *
      0.42 *
      Math.pow(Math.sin(Math.PI * (0.18 + 0.82 * Math.pow(v, 0.8))), 0.85) *
      (i === rows ? 0 : serrate);
    for (let j = -cols; j <= cols; j++) {
      const u = j / cols;
      // 耳朵：葉基兩側往後縮一點，看起來是心形的缺口
      const back = (1 - v) * (1 - v) * Math.abs(u) * length * 0.16;
      const x = v * length - back;
      const z = u * w;
      const y = Math.abs(u) * w * 0.28 - droop * v * v * length;
      pos.push(x, y, z);
      c.copy(vein).lerp(edge, Math.min(1, Math.abs(u) * 1.6));
      col.push(c.r, c.g, c.b);
    }
  }
  return grid(pos, col, rows, cols * 2);
}

// ———— 小工具 ————

/** 一格一格的網：rows+1 列、每列 cols+1 個點，排好的位置和顏色 */
function grid(pos: number[], col: number[], rows: number, cols: number): BufferGeometry {
  const index: number[] = [];
  const w = cols + 1;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * w + j;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** 整個網格塗同一個顏色（頂點色）：跟頂點色的網格合併時才對得起來 */
function paint(g: BufferGeometry, hex: string): BufferGeometry {
  const c = new Color(hex);
  const n = g.attributes['position'].count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  return g;
}

/** 固定種子的亂數（mulberry32）：每朵花每次載入都長一樣 */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
