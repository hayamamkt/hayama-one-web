import {
  BufferAttribute,
  Color,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertMaterial,
  Sphere,
  Vector3,
} from 'three';
import { BREEZE_GLSL, type Breeze } from './breeze';
import type { GrassMask } from './meadow';

export interface TurfOptions {
  /** 草皮多厚（公尺） */
  thickness: number;
  /** 疊幾層殼（手機另外少疊幾層） */
  shells: number;
  /** 一公尺幾根草（草皮的草很細，從殼的切面看出來） */
  density: number;
  /**
   * 整片草皮再乘多少亮度（沒給就是 1）。騎車頁的鏡頭很低，近處看到的是深綠的草葉（meadow.ts），
   * 草皮要壓暗到跟草葉的平均顏色一樣，遠處才不會是一條亮亮的淺綠帶
   */
  tone?: number;
}

/**
 * 島上的草的顏色：照 Quaternius 那包（Ultimate Stylized Nature）的 Grass.png，草根深橄欖、草尖黃綠。
 * 原圖很暗（#2E4312 → #82962F），先照 tools/blender/usn.py 的 Grass 色調提亮，葉山覺得還是太深，再亮一階（2026-12-20）。
 * 草皮（底層 root、頂層 tip）、草葉（meadow.ts）、草皮底下的地面（Breeze.ground）都用這兩個顏色
 */
export const GRASS = { root: new Color('#4A7029'), tip: new Color('#AFD45C') };
/** 地形上草地的綠（Blender 蓋島時的 grass） */
export const GROUND_GREEN = new Color('#8CC56F');
/** 沒鋪草皮的空地：大概是草皮從遠處看的顏色（草根到草尖的這個位置） */
const OPEN = 0.6;
/** 手機只疊這麼多層 */
const PHONE_SHELLS = 5;
/** 遮罩圖每隔幾個像素取一個頂點（遮罩一格約 0.31 公尺，2 格就是 0.62 公尺，跟地形網格差不多） */
const STEP = 2;

/**
 * 有厚度的草皮（shell texturing）：把草地往上疊好幾層「殼」，每層只畫草葉在那個高度的切面，
 * 越上層草葉越細、越少（短的草到不了），疊起來就是一根根草；底層暗、頂層亮，看起來有厚度。
 * 離得遠、一根草比一個像素還小的時候，草改粗一點（格子放大），再遠才變成整塊實心的草皮（不然會閃）。
 *
 * 整座島都鋪（不像 meadow.ts 只長在鏡頭附近），網格只建在遮罩有草的地方，高度在建網格時就算好；
 * 每層殼是同一份網格的分身（instancing），一次畫完，頂層跟著風擺
 */
export class Turf {
  /** 一整塊，或是切開的好幾塊（GrassMask.tile） */
  readonly meshes: Mesh[];
  private readonly geometries: InstancedBufferGeometry[];
  private readonly material: MeshLambertMaterial;
  private readonly shells: number;
  private readonly layers = { value: 1 };

  constructor(
    pixels: ImageData,
    info: GrassMask,
    opts: TurfOptions,
    breeze: Breeze,
    phone: boolean,
  ) {
    this.shells = phone ? Math.min(PHONE_SHELLS, opts.shells) : opts.shells;
    const whole = grid(pixels, info);
    this.geometries = info.tile ? cut(whole, info.tile) : [whole];
    this.limit(Infinity);
    const material = new MeshLambertMaterial({ color: 0xffffff });
    const uniforms = {
      uShells: this.layers,
      uThick: { value: opts.thickness },
      uDensity: { value: opts.density },
      uRoot: { value: GRASS.root.clone().multiplyScalar(opts.tone ?? 1) },
      uTip: { value: GRASS.tip.clone().multiplyScalar(opts.tone ?? 1) },
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, breeze.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${BREEZE_GLSL}\n${TURF_VERTEX}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = turfShell();');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${BREEZE_GLSL}\n${TURF_FRAGMENT}`)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nturfColor(diffuseColor);',
        );
    };
    this.material = material;
    this.meshes = this.geometries.map((geometry) => {
      const mesh = new Mesh(geometry, material);
      mesh.name = 'turf';
      mesh.receiveShadow = true;
      mesh.userData['decor'] = true; // 拍照評分的 ID 圖不畫它（photo-facts）
      return mesh;
    });
  }

  /** 最多疊幾層（降畫質用，見 quality.ts）；厚度不變，只是切得比較粗 */
  limit(shells: number): void {
    const n = Math.min(this.shells, shells);
    for (const g of this.geometries) g.instanceCount = n;
    this.layers.value = n;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.material.dispose();
  }
}

/** 草皮的網格：遮罩圖每 STEP 個像素一個頂點，四個角都沒草的格子不建（草長多少在著色器裡查遮罩圖，見 turfAmount） */
function grid(pixels: ImageData, info: GrassMask): InstancedBufferGeometry {
  const { width, data } = pixels;
  const n = Math.floor(width / STEP);
  const cell = info.size / width;
  const at = (i: number, j: number) =>
    4 * (Math.min(j * STEP, width - 1) * width + Math.min(i * STEP, width - 1));
  const grass = (i: number, j: number) => data[at(i, j)] / 255;
  const index = new Int32Array((n + 1) * (n + 1)).fill(-1);
  const pos: number[] = [];
  const faces: number[] = [];
  const vertex = (i: number, j: number) => {
    const k = j * (n + 1) + i;
    if (index[k] < 0) {
      index[k] = pos.length / 3;
      const p = at(i, j);
      pos.push(
        info.x0 + (i * STEP + 0.5) * cell,
        (data[p + 1] / 255) * info.hmax,
        info.z0 + (j * STEP + 0.5) * cell,
      );
    }
    return index[k];
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (!(grass(i, j) || grass(i + 1, j) || grass(i, j + 1) || grass(i + 1, j + 1))) continue;
      const a = vertex(i, j),
        b = vertex(i + 1, j),
        c = vertex(i + 1, j + 1),
        d = vertex(i, j + 1);
      faces.push(a, d, b, b, d, c);
    }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** 照 size 公尺一格把草皮切開：頂點共用（交界的光影才接得起來），只有三角形分給各塊 */
function cut(whole: InstancedBufferGeometry, size: number): InstancedBufferGeometry[] {
  const pos = whole.attributes['position']!;
  const index = whole.index!.array;
  const tiles = new Map<string, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    const key = `${Math.floor(pos.getX(a) / size)},${Math.floor(pos.getZ(a) / size)}`;
    const faces = tiles.get(key);
    if (faces) faces.push(a, b, c);
    else tiles.set(key, [a, b, c]);
  }
  const at = new Vector3();
  return [...tiles.values()].map((faces) => {
    const tile = new InstancedBufferGeometry();
    tile.attributes = whole.attributes;
    tile.setIndex(faces);
    const points = faces.map((i) => at.clone().fromBufferAttribute(pos, i));
    tile.boundingSphere = new Sphere().setFromPoints(points);
    tile.boundingSphere.radius += 1; // 草比地面高、還會擺
    return tile;
  });
}

const TURF_VERTEX = /* glsl */ `
uniform float uShells;
uniform float uThick;
varying float vLayer;
varying vec2 vTurfXZ;

vec3 turfShell() {
  float layer = (float(gl_InstanceID) + 1.0) / uShells;
  vec3 p = position;
  p.y += layer * uThick + 0.01;
  p.xz += breeze(position.xz, uTime) * layer * layer * uThick * 1.2;  // 越上層擺越多
  vLayer = layer;
  vTurfXZ = position.xz;
  return p;
}
`;

const TURF_FRAGMENT = /* glsl */ `
uniform float uDensity;
uniform vec3 uRoot;
uniform vec3 uTip;
uniform sampler2D uTurfMask;
uniform vec4 uTurfBox;
varying float vLayer;
varying vec2 vTurfXZ;

/**
 * 這裡長多少草（0～1）：每個像素直接查遮罩圖（線性內插），再加一點雜訊。
 * 以前用頂點上的值在三角形裡內插，三角形的斜邊都朝同一邊，草跟沙灘的交界斜斜走過網格時就變成一排鋸齒；
 * 查圖的交界是平滑的曲線，雜訊再讓它彎彎曲曲，像真的草長到沙灘邊
 */
float turfAmount(vec2 xz) {
  float g = texture2D(uTurfMask, (xz - uTurfBox.xy) / uTurfBox.z).r;
  float wobble = vnoise(xz * 0.7) * 0.6 + vnoise(xz * 2.3) * 0.4 - 0.5;
  // 遮罩沒草的地方不長（那裡可能沒有草皮的網格，長出來會被網格的邊切成方的）
  return clamp(g + wobble * 0.3, 0.0, 1.0) * smoothstep(0.0, 0.08, g);
}

/** 這一層殼在這裡有沒有草（1 有、0 沒有）：每 1/density 公尺一格一根草，隨機高矮、站在格子裡的哪裡，越往上越細 */
float turfBlade(vec2 xz, float density, float grow, out float r1) {
  vec2 p = xz * density;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  r1 = breezeHash(cell);
  vec2 spot = 0.2 + 0.6 * vec2(breezeHash(cell + 17.3), breezeHash(cell + 41.7));
  float h = (0.4 + 0.6 * r1) * grow;
  return step(vLayer, h) * step(length(f - spot), 0.6 * (1.0 - vLayer / max(h, 0.001)));
}

void turfColor(inout vec4 color) {
  float grow = smoothstep(0.0, 0.6, turfAmount(vTurfXZ));
  // 一根草比一個像素還小就會閃。以前直接改成實心的一層，遠處就變成平平一片、看不到草，
  // 跟鏡頭附近的草葉（meadow.ts）接不起來。現在先把草「變粗」：格子放大一倍、再一倍（最多三次），
  // 遠處也看得到一根根草和草縫；兩級之間照距離混，才不會看到一圈圈的界線。真的太遠了才變實心
  vec2 cells = fwidth(vTurfXZ * uDensity);
  float level = max(0.0, log2(max(cells.x, cells.y) / 0.35));
  float k = min(floor(level), 3.0);
  float t = level >= 4.0 ? 1.0 : fract(level);
  float r1, r2;
  float fine = turfBlade(vTurfXZ, uDensity / exp2(k), grow, r1);
  float coarse = turfBlade(vTurfXZ, uDensity / exp2(k + 1.0), grow, r2);
  float blade = mix(fine, coarse, t);
  float r = mix(r1, r2, t);
  float slab = step(vLayer, 0.6 * grow);
  float far = clamp(level - 4.0, 0.0, 1.0);
  if (mix(blade, slab, far) < 0.5) discard;
  float patches = vnoise(vTurfXZ * 0.16) * 0.6 + vnoise(vTurfXZ * 0.55) * 0.4;
  float wave = breezeWave(vTurfXZ, uTime);
  color.rgb *= mix(uRoot, uTip, vLayer) * (0.88 + 0.16 * patches + 0.07 * wave) * mix(0.92 + 0.16 * r, 1.0, far);
}
`;

/**
 * 綠色地面要乘多少才變成草的顏色（每個色頻各自除）：
 * under 是草皮底下（草根的顏色），open 是沒鋪草皮的空地（草皮整體的顏色）。tone 跟草皮的一樣
 */
export function groundTint(tone = 1): { under: Vector3; open: Vector3 } {
  const ratio = (c: Color) =>
    new Vector3(c.r / GROUND_GREEN.r, c.g / GROUND_GREEN.g, c.b / GROUND_GREEN.b).multiplyScalar(
      tone,
    );
  return { under: ratio(GRASS.root), open: ratio(GRASS.root.clone().lerp(GRASS.tip, OPEN)) };
}
