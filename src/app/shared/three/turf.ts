import {
  BufferAttribute,
  Color,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertMaterial,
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
}

/** 草皮的顏色（跟地形的草地色一樣），底層乘暗、頂層乘亮 */
const TURF = new Color('#8CC56F');
export const ROOT_SHADE = 0.6;
const TIP_SHADE = 1.12;
/** 手機只疊這麼多層 */
const PHONE_SHELLS = 5;
/** 遮罩圖每隔幾個像素取一個頂點（遮罩一格約 0.31 公尺，2 格就是 0.62 公尺，跟地形網格差不多） */
const STEP = 2;

/**
 * 有厚度的草皮（shell texturing）：把草地往上疊好幾層「殼」，每層只畫草葉在那個高度的切面，
 * 越上層草葉越細、越少（短的草到不了），疊起來就是一根根草；底層暗、頂層亮，看起來有厚度。
 * 離得遠、一根草比一個像素還小的時候，改成整塊實心的草皮（不然會閃）。
 *
 * 整座島都鋪（不像 meadow.ts 只長在鏡頭附近），網格只建在遮罩有草的地方，高度在建網格時就算好；
 * 每層殼是同一份網格的分身（instancing），一次畫完，頂層跟著風擺
 */
export class Turf {
  readonly mesh: Mesh;

  constructor(pixels: ImageData, info: GrassMask, opts: TurfOptions, breeze: Breeze, phone: boolean) {
    const shells = phone ? Math.min(PHONE_SHELLS, opts.shells) : opts.shells;
    const geometry = grid(pixels, info);
    geometry.instanceCount = shells;
    const material = new MeshLambertMaterial({ color: 0xffffff });
    const uniforms = {
      uShells: { value: shells },
      uThick: { value: opts.thickness },
      uDensity: { value: opts.density },
      uTurf: { value: TURF },
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, breeze.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${BREEZE_GLSL}\n${TURF_VERTEX}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = turfShell();');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${BREEZE_GLSL}\n${TURF_FRAGMENT}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nturfColor(diffuseColor);');
    };
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'turf';
    this.mesh.receiveShadow = true;
    this.mesh.userData['decor'] = true; // 拍照評分的 ID 圖不畫它（photo-facts）
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
  }
}

/** 草皮的網格：遮罩圖每 STEP 個像素一個頂點，四個角都沒草的格子不建 */
function grid(pixels: ImageData, info: GrassMask): InstancedBufferGeometry {
  const { width, data } = pixels;
  const n = Math.floor(width / STEP);
  const cell = info.size / width;
  const at = (i: number, j: number) => 4 * (Math.min(j * STEP, width - 1) * width + Math.min(i * STEP, width - 1));
  const grass = (i: number, j: number) => data[at(i, j)] / 255;
  const index = new Int32Array((n + 1) * (n + 1)).fill(-1);
  const pos: number[] = [];
  const amount: number[] = [];
  const faces: number[] = [];
  const vertex = (i: number, j: number) => {
    const k = j * (n + 1) + i;
    if (index[k] < 0) {
      index[k] = pos.length / 3;
      const p = at(i, j);
      pos.push(info.x0 + (i * STEP + 0.5) * cell, (data[p + 1] / 255) * info.hmax, info.z0 + (j * STEP + 0.5) * cell);
      amount.push(data[p] / 255);
    }
    return index[k];
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (!(grass(i, j) || grass(i + 1, j) || grass(i, j + 1) || grass(i + 1, j + 1))) continue;
      const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i + 1, j + 1), d = vertex(i, j + 1);
      faces.push(a, d, b, b, d, c);
    }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('aGrass', new BufferAttribute(new Float32Array(amount), 1));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

const TURF_VERTEX = /* glsl */ `
uniform float uShells;
uniform float uThick;
attribute float aGrass;
varying float vLayer;
varying float vGrass;
varying vec2 vTurfXZ;

vec3 turfShell() {
  float layer = (float(gl_InstanceID) + 1.0) / uShells;
  vec3 p = position;
  p.y += layer * uThick + 0.01;
  p.xz += breeze(position.xz, uTime) * layer * layer * uThick * 1.2;  // 越上層擺越多
  vLayer = layer;
  vGrass = aGrass;
  vTurfXZ = position.xz;
  return p;
}
`;

const TURF_FRAGMENT = /* glsl */ `
uniform float uDensity;
uniform vec3 uTurf;
varying float vLayer;
varying float vGrass;
varying vec2 vTurfXZ;

void turfColor(inout vec4 color) {
  // 每一小格一根草：隨機高矮、隨機站在格子裡的哪裡，越往上越細
  vec2 p = vTurfXZ * uDensity;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float r1 = breezeHash(cell);
  vec2 spot = 0.2 + 0.6 * vec2(breezeHash(cell + 17.3), breezeHash(cell + 41.7));
  float grow = smoothstep(0.0, 0.6, vGrass);
  float h = (0.4 + 0.6 * r1) * grow;
  float blade = step(vLayer, h) * step(length(f - spot), 0.6 * (1.0 - vLayer / max(h, 0.001)));
  // 遠處一根草比一個像素還小：改成實心的一層（高度取平均），才不會閃
  float slab = step(vLayer, 0.6 * grow);
  float far = clamp((fwidth(p.x) - 0.35) * 2.0, 0.0, 1.0);
  if (mix(blade, slab, far) < 0.5) discard;
  float shade = mix(${ROOT_SHADE.toFixed(2)}, ${TIP_SHADE.toFixed(2)}, vLayer);
  float patches = vnoise(vTurfXZ * 0.16) * 0.6 + vnoise(vTurfXZ * 0.55) * 0.4;
  float wave = breezeWave(vTurfXZ, uTime);
  color.rgb *= uTurf * shade * (0.88 + 0.16 * patches + 0.07 * wave) * mix(0.92 + 0.16 * r1, 1.0, far);
}
`;
