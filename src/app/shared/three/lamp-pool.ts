import { PointLight, type Object3D } from 'three';
import { turnedOn } from './sky-cycle';

/** 路燈的燈光顏色、衰減 */
const LAMP_COLOR = '#ffc76e';
const LAMP_DECAY = 2;

/**
 * 路燈的光：只放幾盞真的 PointLight，跟著鏡頭挪到最近的那幾根路燈上。
 *
 * Three.js 的光是整個場景共用的：每多一盞，畫面上每個像素（連整片海）都要多算一次，
 * 亮度是 0 也照算。島放大後路燈有 31 根，一根一盞會把顯示卡拖垮；
 * 遠處的路燈本來就小到看不出地上的光暈，燈泡本身會亮（lamp_glow 材質）就夠了。
 *
 * 白天整組關掉（visible = false），連算都不用算。光的數量變了 Three.js 會重編全部材質，
 * 所以什麼時候開關交給 LightSwitch。
 */
export class LampPool {
  private readonly lights: PointLight[];
  /** 現在每盞光放在哪根路燈上（路燈的索引）；挪動時用來判斷要不要重畫 */
  private readonly at: number[];
  private on = false;
  private intensity = 0;
  private lit = 0;

  /**
   * @param lamps 所有路燈的位置（燈泡底下一點）
   * @param size 真的光最多幾盞
   * @param distance 光照多遠
   */
  constructor(
    private readonly lamps: [number, number, number][],
    size: number,
    distance: number,
  ) {
    const n = Math.min(size, lamps.length);
    this.lights = Array.from({ length: n }, () => {
      const light = new PointLight(LAMP_COLOR, 0, distance, LAMP_DECAY);
      light.visible = false;
      return light;
    });
    this.at = new Array<number>(n).fill(-1);
  }

  /** 加進場景用的 */
  get objects(): Object3D[] {
    return this.lights;
  }

  /** 整組開關（見 LightSwitch） */
  show(on: boolean): void {
    this.on = on;
    for (const light of this.lights) light.visible = on;
  }

  /** 燈全亮時多亮、現在亮到第幾成（一盞一盞輪流亮） */
  setIntensity(intensity: number, lit: number): void {
    this.intensity = intensity;
    this.lit = lit;
    this.lights.forEach((_, k) => this.dim(k));
  }

  private dim(k: number): void {
    this.lights[k].intensity = this.intensity * turnedOn(Math.max(0, this.at[k]), this.lit);
  }

  /**
   * 把光挪到離 (x, z) 最近的幾根路燈上。關著的時候什麼都不做。
   * @returns 有沒有挪動（有就要重畫）
   */
  follow(x: number, z: number): boolean {
    if (!this.on || !this.lights.length) return false;
    const nearest = this.lamps
      .map(([lx, , lz], i) => ({ i, d: (lx - x) ** 2 + (lz - z) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, this.lights.length)
      .map(({ i }) => i)
      .sort((a, b) => a - b);
    if (nearest.every((i, k) => i === this.at[k])) return false;
    nearest.forEach((i, k) => {
      this.at[k] = i;
      this.lights[k].position.set(...this.lamps[i]);
      this.dim(k);
    });
    return true;
  }
}
