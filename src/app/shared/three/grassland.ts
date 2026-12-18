import { LinearFilter, NoColorSpace, TextureLoader, type Mesh, type Texture } from 'three';
import type { Breeze } from './breeze';
import { Meadow, type GrassMask, type MeadowOptions } from './meadow';
import { groundTint, Turf, type TurfOptions } from './turf';

export interface GrasslandOptions {
  turf: TurfOptions;
  meadow: MeadowOptions;
  /** 遠景再鋪一層稀疏、粗一點的草葉，接在 meadow 外圈，草才不會在某一條線突然冒出來（沒給就沒有） */
  far?: MeadowOptions;
}

/**
 * 島上的草地：整島鋪的草皮（turf.ts，有厚度）＋鏡頭附近比較高的草葉（meadow.ts），
 * 有給 far 的話外圈再一層稀疏的草葉（也是 meadow.ts，中間挖空）。
 * 兩個都看同一張遮罩圖（<模型>.grass.png）：草皮讀像素建網格，草葉在著色器裡讀貼圖
 */
export class Grassland {
  readonly meshes: Mesh[];

  private constructor(
    private readonly mask: Texture,
    private readonly turf: Turf,
    private readonly meadows: Meadow[],
  ) {
    this.meshes = [turf.mesh, ...meadows.map((m) => m.mesh)];
  }

  /** 沒有遮罩圖（出海的島）回傳 null */
  static async load(
    url: string,
    info: GrassMask | undefined,
    opts: GrasslandOptions,
    breeze: Breeze,
  ) {
    if (!info) return null;
    const mask = await new TextureLoader().loadAsync(url).catch(() => null);
    if (!mask) return null;
    mask.flipY = false; // 圖的第一列就是 z0，不用翻
    mask.colorSpace = NoColorSpace; // 存的是數字（多少草、多高），不是顏色
    mask.minFilter = mask.magFilter = LinearFilter;
    mask.generateMipmaps = false;
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const turf = new Turf(pixelsOf(mask.image as HTMLImageElement), info, opts.turf, breeze, phone);
    const meadows = [opts.meadow, opts.far]
      .filter((o) => !!o)
      .map((o) => new Meadow(mask, info, o, breeze, phone));
    // 地面的綠換成草的顏色：草皮底下是草根、沒鋪的空地是草皮整體的顏色（Breeze.ground 照遮罩換）
    breeze.uniforms.uTurfMask.value = mask;
    breeze.uniforms.uTurfBox.value.set(info.x0, info.z0, info.size, info.hmax);
    const tint = groundTint(opts.turf.tone);
    breeze.uniforms.uTurfRoot.value.copy(tint.under);
    breeze.uniforms.uGroundOpen.value.copy(tint.open);
    return new Grassland(mask, turf, meadows);
  }

  /** 草葉跟著鏡頭走（世界座標的 x、z，通常是鏡頭前面一點） */
  follow(x: number, z: number): void {
    for (const m of this.meadows) m.follow(x, z);
  }

  dispose(): void {
    this.turf.dispose();
    for (const m of this.meadows) m.dispose();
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
