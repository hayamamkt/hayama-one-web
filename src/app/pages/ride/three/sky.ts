import { CanvasTexture, Color, EquirectangularReflectionMapping, SRGBColorSpace } from 'three';

/**
 * 天空的顏色：zenith 頭頂、upper 半空（約抬頭 25 度）、horizon 地平線那一圈（偏白，也是遠方的霧色）。
 * haze：霧最多吃掉遠方的海幾成。不到 1，海平線外的海才會比天空深一階，看得出海平線。
 * sheen：遠海映著天光的程度（越貼近海平線越亮）。映的是半空那段比較藍的天，遠海才不會被霧染得灰灰的
 */
const SKY = {
  day: { zenith: '#3f8fcf', upper: '#82bfe4', horizon: '#dcebf1', haze: 0.6, sheen: 0.4 },
  night: { zenith: '#081631', upper: '#173259', horizon: '#3a5a80', haze: 0.6, sheen: 0.35 },
} as const;

export interface SkyLook {
  /** 當背景的漸層（跟著鏡頭轉，抬頭低頭也對得上） */
  background: CanvasTexture;
  /** 霧色＝地平線那圈天空 */
  fog: Color;
  /** 霧最多吃掉遠方幾成 */
  haze: number;
  /** 映在遠海上的天光：顏色、多明顯 */
  glow: Color;
  sheen: number;
}

/**
 * 上深下淺的天空：一張很窄的等距柱狀貼圖，上下方向就是仰角。
 * 地平線以下塗成海底那一大片盡頭的顏色（遠海先映上天光、再被霧吃到 haze 成，跟 sea.ts 同一套算法），
 * 海跟背景才接得起來，站在高處也不會露出一條縫
 */
export function paintSky(night: boolean, farSea: Color): SkyLook {
  const look = SKY[night ? 'night' : 'day'];
  const fog = new Color(look.horizon);
  const glow = new Color(look.upper);
  const sea = farSea.clone().lerp(glow, look.sheen).lerp(fog, look.haze);

  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // 貼圖的 0 是正上方、0.5 是地平線、1 是正下方
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, look.zenith);
  g.addColorStop(0.22, look.zenith);
  g.addColorStop(0.36, look.upper);
  g.addColorStop(0.47, look.horizon);
  g.addColorStop(0.5, look.horizon);
  g.addColorStop(0.5, `#${sea.getHexString()}`);
  g.addColorStop(1, `#${sea.getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const background = new CanvasTexture(canvas);
  background.mapping = EquirectangularReflectionMapping;
  background.colorSpace = SRGBColorSpace;
  return { background, fog, haze: look.haze, glow, sheen: look.sheen };
}
