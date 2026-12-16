import { LinearFilter, NoColorSpace, TextureLoader, type Mesh, type Texture } from 'three';
import type { Breeze } from './breeze';
import { Meadow, type GrassMask, type MeadowOptions } from './meadow';
import { ROOT_SHADE, Turf, type TurfOptions } from './turf';

export interface GrasslandOptions {
  turf: TurfOptions;
  meadow: MeadowOptions;
}

/**
 * 島上的草地：整島鋪的草皮（turf.ts，有厚度）＋鏡頭附近比較高的草葉（meadow.ts）。
 * 兩個都看同一張遮罩圖（<模型>.grass.png）：草皮讀像素建網格，草葉在著色器裡讀貼圖
 */
export class Grassland {
  readonly meshes: Mesh[];

  private constructor(
    private readonly mask: Texture,
    private readonly turf: Turf,
    private readonly meadow: Meadow,
  ) {
    this.meshes = [turf.mesh, meadow.mesh];
  }

  /** 沒有遮罩圖（出海的島）回傳 null */
  static async load(url: string, info: GrassMask | undefined, opts: GrasslandOptions, breeze: Breeze) {
    if (!info) return null;
    const mask = await new TextureLoader().loadAsync(url).catch(() => null);
    if (!mask) return null;
    mask.flipY = false; // 圖的第一列就是 z0，不用翻
    mask.colorSpace = NoColorSpace; // 存的是數字（多少草、多高），不是顏色
    mask.minFilter = mask.magFilter = LinearFilter;
    mask.generateMipmaps = false;
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const turf = new Turf(pixelsOf(mask.image as HTMLImageElement), info, opts.turf, breeze, phone);
    const meadow = new Meadow(mask, info, opts.meadow, breeze, phone);
    // 草皮底下的地面壓暗成草根的顏色（Breeze.ground 照遮罩壓）
    breeze.uniforms.uTurfMask.value = mask;
    breeze.uniforms.uTurfBox.value.set(info.x0, info.z0, info.size, info.hmax);
    breeze.uniforms.uTurfRoot.value = ROOT_SHADE;
    return new Grassland(mask, turf, meadow);
  }

  /** 草葉跟著鏡頭走（世界座標的 x、z，通常是鏡頭前面一點） */
  follow(x: number, z: number): void {
    this.meadow.follow(x, z);
  }

  dispose(): void {
    this.turf.dispose();
    this.meadow.dispose();
    this.mask.dispose();
  }
}

function pixelsOf(image: HTMLImageElement): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, image.width, image.height);
}
