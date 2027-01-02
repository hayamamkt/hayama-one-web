import { LinearFilter, NoColorSpace, TextureLoader, type Mesh, type Texture } from 'three';
import { within } from './patience';
import type { Breeze } from './breeze';
import { Meadow, type GrassMask, type MeadowOptions } from './meadow';
import type { QualityLevel } from './quality';
import { groundTint, Turf, type TurfOptions } from './turf';

/** 遮罩圖最多等多久（毫秒），等不到就先不長草 */
const MASK_WAIT = 10_000;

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
    this.meshes = [...turf.meshes, ...meadows.map((m) => m.mesh)];
  }

  /** 沒有遮罩圖（出海的島）回傳 null */
  static async load(
    url: string,
    info: GrassMask | undefined,
    opts: GrasslandOptions,
    breeze: Breeze,
    /** 這個位置（世界座標 x、z）不長草：廣場、走道 */
    clear?: (x: number, z: number) => boolean,
  ) {
    if (!info) return null;
    const mask = await within(
      new TextureLoader().loadAsync(url).catch(() => null),
      MASK_WAIT,
    );
    if (!mask) return null;
    mask.flipY = false; // 圖的第一列就是 z0，不用翻
    mask.colorSpace = NoColorSpace; // 存的是數字（多少草、多高），不是顏色
    mask.minFilter = mask.magFilter = LinearFilter;
    mask.generateMipmaps = false;
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const pixels = pixelsOf(mask.image as HTMLImageElement);
    if (clear) carve(pixels, info, clear);
    const canvas = document.createElement('canvas');
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    mask.image = canvas as unknown as HTMLImageElement;
    mask.needsUpdate = true;
    const turf = new Turf(pixels, info, opts.turf, breeze, phone);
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

  /** 照畫質調整草皮層數和草葉多寡 */
  setQuality(q: QualityLevel): void {
    this.turf.limit(q.shells);
    for (const m of this.meadows) m.thin(q.blades);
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

/** 把不長草的地方在遮罩上抹掉（R 是長多少草） */
function carve(pixels: ImageData, info: GrassMask, clear: (x: number, z: number) => boolean): void {
  const { width, height, data } = pixels;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = info.x0 + ((i + 0.5) / width) * info.size;
      const z = info.z0 + ((j + 0.5) / height) * info.size;
      if (clear(x, z)) data[(j * width + i) * 4] = 0;
    }
  }
}
