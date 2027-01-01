import {
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Vector3,
} from 'three';
import {
  type Blend,
  mixColor,
  mixNumber,
  type PerHour,
  sunDisc,
} from '../../../shared/three/sky-cycle';

import type { SeaTone } from '../../../shared/three/sea';

interface SkyLook {
  zenith: string;
  upper: string;
  horizon: string;
  haze: number;
  sheen: number;
  halo: string;
}

/**
 * 天空的顏色：zenith 頭頂、upper 半空（約抬頭 25 度）、horizon 地平線那一圈（也是遠方的霧色）。
 * haze：霧最多吃掉遠方的海幾成。不到 1，海平線外的海才會比天空深一階，看得出海平線。
 * sheen：遠海映著天光的程度（越貼近海平線越亮）。映的是半空那段的天，遠海才不會被霧染得灰灰的。
 * halo：太陽旁邊那圈光暈
 */
const SKY: PerHour<SkyLook> = {
  day: {
    zenith: '#3f8fcf',
    upper: '#82bfe4',
    horizon: '#dcebf1',
    haze: 0.6,
    sheen: 0.4,
    halo: '#ffe9b8',
  },
  dusk: {
    zenith: '#3b4a86',
    upper: '#c9788f',
    horizon: '#f7b27c',
    haze: 0.55,
    sheen: 0.4,
    halo: '#ff9a3d',
  },
  night: {
    zenith: '#081631',
    upper: '#173259',
    horizon: '#3a5a80',
    haze: 0.6,
    sheen: 0.35,
    halo: '#5a4a80',
  },
  dawn: {
    zenith: '#5b86bd',
    upper: '#c3b3d6',
    horizon: '#fbd5c4',
    haze: 0.6,
    sheen: 0.4,
    halo: '#ffd391',
  },
};
/** 看得到太陽和光暈的程度：白天的太陽在很高的地方，照舊不畫 */
const DISC: PerHour<number> = { day: 0, dusk: 1, night: 0, dawn: 1 };

/**
 * 天空：一顆永遠包著鏡頭的球，照看出去的仰角上色（上深下淺），傍晚和清晨多一顆貼著海面的太陽。
 * 地平線以下塗成海底那一大片盡頭的顏色（遠海先映上天光、再被霧吃到 haze 成，跟 sea.ts 同一套算法），
 * 海跟天空才接得起來，站在高處也不會露出一條縫
 */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  /** 霧色＝地平線那圈天空 */
  readonly fog = new Color();
  /** 映在遠海上的天光：顏色、多明顯 */
  readonly glow = new Color();
  haze = 0;
  sheen = 0;
  private readonly zenith = new Color();
  private readonly far = new Color();
  private readonly halo = new Color();

  constructor() {
    const material = new ShaderMaterial({
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uZenith: { value: new Color() },
        uUpper: { value: new Color() },
        uHorizon: { value: new Color() },
        uFar: { value: new Color() },
        uHalo: { value: new Color() },
        uDisc: { value: 0 },
        uWash: { value: new Color() },
        uWashed: { value: 0 },
        uSun: { value: sunDisc({ a: 'day', b: 'day', k: 0 }) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position.z = 0.0; // 球很小，不要被鏡頭的近平面切掉
        }`,
      // 顏色直接在螢幕的色彩空間裡調，跟用小畫家拉漸層一樣，不過色調映射
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uUpper;
        uniform vec3 uHorizon;
        uniform vec3 uFar;
        uniform vec3 uHalo;
        uniform vec3 uSun;
        uniform float uDisc;
        uniform vec3 uWash;
        uniform float uWashed;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float up = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265; // 地平線 0、頭頂 0.5
          vec3 col = mix(uHorizon, uUpper, clamp((up - 0.03) / 0.11, 0.0, 1.0));
          col = mix(col, uZenith, clamp((up - 0.14) / 0.14, 0.0, 1.0));
          if (uDisc > 0.0) {
            float c = max(dot(d, uSun), 0.0);
            col = mix(col, uHalo, uDisc * (0.55 * pow(c, 8.0) + 0.45 * pow(c, 90.0)));
            float disc = smoothstep(0.99925, 0.9994, c); // 半徑約 2 度，比真的大一點，像畫出來的
            col = mix(col, vec3(1.0, 0.95, 0.8), uDisc * disc);
          }
          // 海平面底下：太陽那一側跟著海一起染色（見 sea.ts 的 seaWash）
          float side = dot(normalize(d.xz + 1e-4), normalize(uSun.xz + 1e-4));
          vec3 sea = mix(uFar, uWash, uWashed * smoothstep(-0.1, 0.3, side));
          gl_FragColor = vec4(d.y < 0.0 ? sea : col, 1.0);
        }`,
    });
    this.mesh = new Mesh(new SphereGeometry(1, 32, 16), material);
    this.mesh.name = 'sky';
    this.mesh.renderOrder = -1000; // 最先畫，其他東西都蓋在上面
    this.mesh.frustumCulled = false;
    this.mesh.userData['decor'] = true; // 拍照量東西時不算擋住人
  }

  /** 照天色上色；sea 是外海盡頭的樣子 */
  paint(m: Blend, { far: farSea, wash, washed }: SeaTone): void {
    const [a, b] = [SKY[m.a], SKY[m.b]];
    mixColor(this.zenith, m, a.zenith, b.zenith);
    mixColor(this.glow, m, a.upper, b.upper);
    mixColor(this.fog, m, a.horizon, b.horizon);
    mixColor(this.halo, m, a.halo, b.halo);
    this.haze = a.haze + (b.haze - a.haze) * m.k;
    this.sheen = a.sheen + (b.sheen - a.sheen) * m.k;
    this.far.copy(farSea).lerp(this.glow, this.sheen).lerp(this.fog, this.haze);
    const u = this.mesh.material.uniforms;
    const put = (name: string, c: Color) => c.getRGB(u[name]!.value as Color, SRGBColorSpace);
    put('uZenith', this.zenith);
    put('uUpper', this.glow);
    put('uHorizon', this.fog);
    put('uFar', this.far);
    put('uHalo', this.halo);
    // 染上去的顏色一樣要隔著天光和霧
    put('uWash', this.halo.copy(wash).lerp(this.glow, this.sheen).lerp(this.fog, this.haze));
    u['uWashed']!.value = washed;
    u['uDisc']!.value = mixNumber(m, DISC);
    (u['uSun']!.value as Vector3).copy(sunDisc(m));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
