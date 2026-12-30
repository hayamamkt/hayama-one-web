import {
  AdditiveBlending,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 五種蟲的模型：幾個基本形狀拼的，顏色寫在頂點上，全部共用三種材質。
 * 比真的蟲大很多（蝴蝶翅膀張開 45 公分），不然從路上看只剩一個點。
 * 頭都朝 +z，跟腳踏車一樣；身體一個網格，會動的翅膀另外一個。
 */
export interface BugModel {
  root: Group;
  /** 會搧的翅膀：左右對稱，照 z 軸轉（左邊轉正的、右邊轉負的） */
  wings: Mesh[];
}

type Paint = [geometry: BufferGeometry, color: string];

function paint([geometry, hex]: Paint): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  g.deleteAttribute('uv');
  const { r, g: green, b } = new Color(hex);
  const n = g.attributes['position']!.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([r, green, b], i * 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

function merge(...parts: Paint[]): BufferGeometry {
  const list = parts.map(paint);
  const out = mergeGeometries(list);
  for (const g of list) g.dispose();
  return out;
}

const ball = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx, seg = 10) =>
  new SphereGeometry(1, seg, Math.ceil(seg * 0.7)).scale(rx, ry, rz).translate(x, y, z);

/** 一根從 a 到 b 的細棍（腳、觸角、犄角）：躺在 x、y、z 三個方向的差照角度轉過去 */
function stick(a: [number, number, number], b: [number, number, number], r: number, tip = r) {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  return new CylinderGeometry(tip, r, len, 5)
    .translate(0, len / 2, 0)
    .rotateX(Math.acos(dy / len))
    .rotateY(Math.atan2(dx, dz))
    .translate(...a);
}

/** 一片平躺的翅膀：根部在原點，往 +x 伸 long、前後寬 wide，中心往前（+z）偏 sweep */
function wing(long: number, wide: number, sweep: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(long * 0.3, sweep + wide * 0.7, long * 0.95, sweep + wide * 0.8, long, sweep);
  s.bezierCurveTo(long, sweep - wide * 0.6, long * 0.4, sweep - wide * 0.6, 0, 0);
  return new ShapeGeometry(s, 6).rotateX(Math.PI / 2); // 圖形的 y 變成 +z（往前）
}

/** 兩邊的翅膀。右邊是左邊照鏡子：每個三角形的頂點順序要倒過來，才不會裡外相反、照不到光 */
function wingPair(left: () => Paint[], material: Material): Mesh[] {
  const l = merge(...left());
  const r = l.clone().scale(-1, 1, 1);
  for (const { array, itemSize } of Object.values(r.attributes))
    for (let i = 0; i < array.length; i += itemSize * 3)
      for (let k = 0; k < itemSize; k++) {
        const [a, b] = [i + itemSize + k, i + itemSize * 2 + k];
        [array[a], array[b]] = [array[b]!, array[a]!];
      }
  return [new Mesh(l, material), new Mesh(r, material)];
}

const EYES = '#1d1a22';

export class BugModels {
  private readonly body = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  /** 甲蟲的殼：亮亮的，晚上才有反光；自己帶一點點光，不會跟樹皮黑成一塊 */
  private readonly shell = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.22,
    emissive: '#2e160c',
    emissiveIntensity: 1,
  });
  private readonly wing = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.6,
  });
  private readonly halo = new CanvasTexture(haloImage());
  /** 每隻螢火蟲同一群、一起亮，所以共用一份光暈 */
  readonly glow = new MeshBasicMaterial({
    map: this.halo,
    color: '#d8ff6a',
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  private readonly haloShape = new PlaneGeometry(0.44, 0.44);

  butterfly(color: string, tip: string): BugModel {
    const body = merge(
      [ball(0, 0, 0, 0.018, 0.018, 0.09), '#4a3a33'],
      [ball(0, 0.008, 0.1, 0.024), '#4a3a33'],
      [stick([0.008, 0.02, 0.11], [0.05, 0.07, 0.19], 0.004), '#4a3a33'],
      [stick([-0.008, 0.02, 0.11], [-0.05, 0.07, 0.19], 0.004), '#4a3a33'],
    );
    const wings = wingPair(
      // 深色的邊夾在中間，兩面都貼上一層小一點的花色：從上面、從下面看都有顏色
      () => [
        [wing(0.23, 0.16, 0.08), tip],
        [wing(0.16, 0.13, -0.09), tip],
        ...[0.005, -0.005].flatMap((y): Paint[] => [
          [wing(0.19, 0.125, 0.066).translate(0.004, y, 0.004), color],
          [wing(0.128, 0.1, -0.074).translate(0.004, y, -0.004), color],
        ]),
      ],
      this.wing,
    );
    return this.build('butterfly', body, wings);
  }

  bee(): BugModel {
    const yellow = '#f6b821';
    const dark = '#3a2a1c';
    const body = merge(
      [ball(0, 0, 0.09, 0.075, 0.075, 0.07, 12), yellow],
      [ball(0, 0, -0.06, 0.088, 0.085, 0.12, 14), yellow],
      [
        new CylinderGeometry(0.087, 0.089, 0.035, 14).rotateX(Math.PI / 2).translate(0, 0, -0.045),
        dark,
      ],
      [
        new CylinderGeometry(0.068, 0.08, 0.035, 14).rotateX(Math.PI / 2).translate(0, 0, -0.115),
        dark,
      ],
      [new ConeGeometry(0.018, 0.05, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.195), dark],
      [ball(0, 0.005, 0.165, 0.052), dark],
      [ball(0.036, 0.022, 0.196, 0.017), '#ffffff'],
      [ball(-0.036, 0.022, 0.196, 0.017), '#ffffff'],
      [stick([0.015, 0.045, 0.18], [0.04, 0.1, 0.23], 0.005), dark],
      [stick([-0.015, 0.045, 0.18], [-0.04, 0.1, 0.23], 0.005), dark],
    );
    const wings = wingPair(
      () => [
        [wing(0.17, 0.09, -0.04).translate(0.02, 0.07, 0.06), '#eaf6ff'],
        [wing(0.12, 0.07, -0.05).translate(0.02, 0.065, 0.02), '#d4e8f5'],
      ],
      this.wing,
    );
    return this.build('bee', body, wings);
  }

  dragonfly(color: string): BugModel {
    const body = merge(
      [ball(0, 0, 0.07, 0.036, 0.04, 0.07), color],
      [new CapsuleGeometry(0.016, 0.32, 3, 8).rotateX(Math.PI / 2).translate(0, 0, -0.17), color],
      [ball(0, 0, -0.34, 0.021, 0.021, 0.035), '#2c3a4a'],
      [ball(0.024, 0.014, 0.155, 0.028), '#7a2f2f'],
      [ball(-0.024, 0.014, 0.155, 0.028), '#7a2f2f'],
    );
    const wings = wingPair(
      () => [
        [wing(0.34, 0.065, 0.05).translate(0.01, 0.034, 0.08), '#dff2f7'],
        [wing(0.31, 0.075, -0.05).translate(0.01, 0.032, 0.03), '#c9e6ef'],
        [ball(0.31, 0.038, 0.128, 0.018, 0.003, 0.007, 6), '#54707c'],
      ],
      this.wing,
    );
    return this.build('dragonfly', body, wings);
  }

  /** 螢火蟲：身體小小一隻，後面跟一片永遠朝著鏡頭的光暈 */
  firefly(): BugModel & { halo: Mesh } {
    const body = merge(
      [ball(0, 0, 0.02, 0.02, 0.018, 0.045), '#2b2622'],
      [ball(0, 0, 0.07, 0.018), '#c2452d'],
      [ball(0, -0.002, -0.035, 0.019, 0.017, 0.026), '#d9e88a'],
    );
    const halo = new Mesh(this.haloShape, this.glow);
    halo.name = 'halo';
    return { ...this.build('firefly', body, []), halo };
  }

  /** 獨角仙：頭朝上趴在樹幹上，模型一樣頭朝 +z、肚子朝 -y */
  beetle(): BugModel {
    const shell = '#8a4322';
    const dark = '#3d1c10';
    const legs: Paint[] = [-1, 1].flatMap((side) =>
      [0.12, 0.0, -0.1].map((z, i): Paint => [
        stick(
          [side * 0.07, 0.03, z],
          [side * 0.19, -0.03, z + [0.09, 0.0, -0.08][i]!],
          0.012,
          0.007,
        ),
        dark,
      ]),
    );
    const body = merge(
      [ball(0, 0.045, -0.06, 0.115, 0.08, 0.16, 16), shell],
      [ball(0, 0.05, 0.1, 0.095, 0.07, 0.075, 14), '#6e3018'],
      [
        new CapsuleGeometry(0.003, 0.24, 2, 4).rotateX(Math.PI / 2).translate(0, 0.123, -0.07),
        dark,
      ],
      [ball(0, 0.035, 0.185, 0.045, 0.035, 0.04), dark],
      // 頭上往前伸的大犄角，尾端分岔；胸口還有一根小的
      [stick([0, 0.045, 0.2], [0, 0.13, 0.35], 0.017, 0.013), dark],
      [stick([0, 0.128, 0.345], [0.055, 0.18, 0.4], 0.012, 0.006), dark],
      [stick([0, 0.128, 0.345], [-0.055, 0.18, 0.4], 0.012, 0.006), dark],
      [stick([0, 0.11, 0.11], [0, 0.17, 0.18], 0.016, 0.006), dark],
      ...legs,
    );
    const root = new Group();
    root.name = 'thing_beetle';
    root.add(new Mesh(body, this.shell));
    return { root, wings: [] };
  }

  dispose(): void {
    this.halo.dispose();
  }

  private build(name: string, body: BufferGeometry, wings: Mesh[]): BugModel {
    const root = new Group();
    root.name = `thing_${name}`;
    root.add(new Mesh(body, this.body), ...wings);
    return { root, wings };
  }
}

/** 中間亮、外圈慢慢淡掉的圓 */
function haloImage(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.16, 'rgba(255,255,255,0.9)');
  fade.addColorStop(0.42, 'rgba(255,255,255,0.5)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return c;
}
