import {
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  TextureLoader,
  Vector2,
  Vector4,
  type Texture,
} from 'three';
import { BREEZE_GLSL, type Breeze } from './breeze';

/**
 * 草地遮罩圖蓋住的範圍（tools/blender/build_island.py 的 build_grass_mask 產生，寫在島的 json 裡）。
 * 圖是 <模型>.grass.png：R 是這裡長多少草，G 是地面高度（0～hmax 公尺）
 */
export interface GrassMask {
  x0: number;
  z0: number;
  size: number;
  hmax: number;
}

export interface MeadowOptions {
  /** 草葉幾根（手機自動只種三分之一） */
  count: number;
  /** 長草的那一塊有多大（公尺，正方形）：跟著鏡頭走，邊緣慢慢變矮 */
  tile: number;
  /** 草葉多高、多寬（公尺，每根會再隨機高矮） */
  height: number;
  width: number;
}

/** 草根、草尖的顏色：草根跟地面（地形的草地色）一樣，草縫才看不出來 */
const ROOT = new Color('#7DB863');
const TIP = new Color('#B4DD86');
/** 手機（手指操作的螢幕）只種這麼多 */
const PHONE_SHARE = 1 / 3;

/**
 * 整片會隨風擺的草皮：幾萬根草葉一次畫完（一根 5 個三角形）。
 *
 * 草葉不是真的種滿整座島，而是只長在鏡頭附近一塊 tile × tile 的地方，跟著鏡頭走：
 * 每根草葉有自己在這一塊裡的位置，換算到世界座標時取「離中心最近的那一份」（像磁磚一樣一直鋪過去），
 * 所以鏡頭往前，後面的草會繞到前面長，草本身在地上不會滑動。遠處沒有草葉，靠地面的花紋（Breeze.ground）撐。
 *
 * 位置、高度、要不要長全在頂點著色器裡算：讀遮罩圖決定這裡長不長草、地面多高，每幀 CPU 只更新中心點
 */
export class Meadow {
  readonly mesh: Mesh;
  private readonly center = { value: new Vector2() };

  private constructor(
    private readonly mask: Texture,
    info: GrassMask,
    opts: MeadowOptions,
    breeze: Breeze,
  ) {
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const count = Math.round(opts.count * (phone ? PHONE_SHARE : 1));
    const geometry = blade();
    geometry.instanceCount = count;
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));

    const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: DoubleSide });
    const uniforms = {
      uMask: { value: mask },
      uMaskBox: { value: new Vector4(info.x0, info.z0, info.size, info.hmax) },
      uCenter: this.center,
      uTile: { value: opts.tile },
      uBlade: { value: new Vector2(opts.width, opts.height) },
      uRoot: { value: ROOT },
      uTip: { value: TIP },
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, breeze.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${MEADOW_VERTEX}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', 'vec3 transformed = meadowBlade();');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uRoot;\nuniform vec3 uTip;\nvarying float vBladeY;\nvarying float vTint;',
        )
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb *= mix(uRoot, uTip, vBladeY) * vTint;',
        );
    };

    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'meadow';
    this.mesh.frustumCulled = false; // 草葉的位置在著色器裡才算出來，three 算的包圍盒不準
    this.mesh.receiveShadow = true;
    this.mesh.userData['decor'] = true; // 拍照評分的 ID 圖不畫它（photo-facts）
  }

  /** 讀遮罩圖、種好草；沒有遮罩圖（出海的島）回傳 null */
  static async load(url: string, info: GrassMask | undefined, opts: MeadowOptions, breeze: Breeze) {
    if (!info) return null;
    const mask = await new TextureLoader().loadAsync(url).catch(() => null);
    if (!mask) return null;
    mask.flipY = false; // 圖的第一列就是 z0，不用翻
    mask.colorSpace = NoColorSpace; // 存的是數字（多少草、多高），不是顏色
    mask.minFilter = mask.magFilter = LinearFilter;
    mask.generateMipmaps = false;
    return new Meadow(mask, info, opts, breeze);
  }

  /** 草皮的中心（世界座標的 x、z）：通常是鏡頭前面一點 */
  follow(x: number, z: number): void {
    this.center.value.set(x, z);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mask.dispose();
  }
}

/**
 * 一根草葉：x 是橫向（-0.5～0.5），y 是高度（0～1），往上越來越窄，尖端一個點。
 * 7 個頂點、5 個三角形
 */
function blade(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  // prettier-ignore
  const pos = new Float32Array([
    -0.5, 0, 0,   0.5, 0, 0,
    -0.38, 0.45, 0,  0.38, 0.45, 0,
    -0.2, 0.8, 0,    0.2, 0.8, 0,
    0, 1, 0,
  ]);
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6]);
  return geometry;
}

/** 草葉的頂點著色器：從這一根的種子算出它長在哪、多高、往哪擺 */
const MEADOW_VERTEX = /* glsl */ `
${BREEZE_GLSL}
uniform sampler2D uMask;
uniform vec4 uMaskBox;   // x0, z0, size, hmax
uniform vec2 uCenter;
uniform float uTile;
uniform vec2 uBlade;     // 寬、高
attribute vec4 aSeed;    // 在這一塊裡的位置 (x, y)、要不要長、高矮與朝向
varying float vBladeY;
varying float vTint;

vec3 meadowBlade() {
  // 這一根在這一塊裡的位置，換到離中心最近的那一份
  vec2 local = (aSeed.xy - 0.5) * uTile;
  vec2 at = local + uTile * floor((uCenter - local) / uTile + 0.5);
  vec4 mask = texture2D(uMask, (at - uMaskBox.xy) / uMaskBox.z);
  // 這裡長多少草（遮罩）、離中心多遠（邊緣慢慢變矮）
  // 種子 z 決定這根要多少草才長（遮罩是 0 的地方一根都不長）
  float need = 0.05 + 0.85 * aSeed.z;
  float grow = smoothstep(need - 0.05, need + 0.1, mask.r);
  float edge = 1.0 - smoothstep(0.7, 1.0, length(at - uCenter) / (0.5 * uTile));
  float h = uBlade.y * (0.55 + 0.9 * aSeed.w) * grow * edge;
  float w = uBlade.x * (0.8 + 0.4 * fract(aSeed.w * 7.0)) * step(0.001, h);
  float turn = aSeed.w * 43.0;
  vec2 across = vec2(cos(turn), sin(turn));
  float y = position.y;
  vec3 p = vec3(at.x, mask.g * uMaskBox.w - 0.02, at.y);
  p.xz += across * position.x * w;
  p.y += y * h;
  // 風：草尖擺最多、草根不動；擺過去的時候草葉看起來變矮一點
  vec2 lean = breeze(at, uTime) * 0.55 * y * y * h;
  p.xz += lean;
  p.y -= dot(lean, lean) * 0.5 / max(h, 0.01);
  vBladeY = y;
  vTint = 0.85 + 0.3 * fract(aSeed.w * 13.0);
  return p;
}
`;
