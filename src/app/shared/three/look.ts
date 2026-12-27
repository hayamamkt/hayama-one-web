import {
  Color,
  type DirectionalLight,
  DoubleSide,
  type HemisphereLight,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { Neon } from './neon';

/** 白天、晚上的天光與陽光（晚上是月光）；lamp 是路燈的亮度 */
export const LIGHT = {
  day: { sky: '#fff4e0', ground: '#7fb0b0', hemi: 1.7, sun: '#ffe1b8', sunI: 2.6, lamp: 0 },
  night: { sky: '#6f84c4', ground: '#1a2444', hemi: 0.75, sun: '#9db8ff', sunI: 0.55, lamp: 14 },
};

/**
 * 會發光的材質（依 Blender 裡的材質名稱）：[名稱, 夜晚改用的顏色, 白天強度, 夜晚強度]。
 * 霓虹（neon_<色碼>）另外由 Neon 處理：白天不亮、晚上閃爍
 */
const GLOW: [RegExp, string | null, number, number][] = [
  [/^window$/, '#ffd77a', 0, 1.1],
  [/^window_warm$/, '#ffd77a', 0.08, 1.2],
  [/^window_sigil$/, null, 0.35, 1.6],
  [/^lamp_glow$/, '#ffe2a0', 0, 2.2],
  [/^dice$/, null, 0.15, 0.9],
  [/^sigiroll_ink$/, '#8a7ad0', 0, 0.035], // 塔、窩、龍都很黑：晚上帶一點紫光才看得到
  [/^sign_yellow$/, null, 0, 0.35],
];

interface Glow {
  material: MeshStandardMaterial;
  day: number;
  night: number;
  base: Color;
  nightColor: Color | null;
}

/**
 * 島的「樣子」：把 glTF 的材質換成乾淨的版本，並依白天晚上調整燈光、窗戶、霓虹。
 * 葉山的島和出海騎車的島共用
 */
/**
 * 小草、小花、灌木的影子又小又淡，卻佔了陰影圖三成以上的三角形：不投影，其他照舊。
 * 預設（沒給 castShadow）的 adopt 也用這個
 */
export const castsShadow = (mesh: Mesh): boolean => {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return !mats.some((m) => /^usn_(Grass|Flowers|Bush_Leaves)/.test(m.name));
};

export class Look {
  readonly neon = new Neon();
  private readonly glows: Glow[] = [];
  private readonly converted = new Map<Material, MeshStandardMaterial>();
  /** 水紋流動用的時間（秒），每一格由 update 更新 */
  private readonly flowTime = { value: 0 };
  /** 晚上 1、白天 0：河水晚上自己亮一點 */
  private readonly nightMix = { value: 0 };

  /**
   * 整個模型的材質換一遍，順便開陰影。
   * @param castShadow 哪些網格要投影（預設：除了小草、小花、灌木都投影）
   */
  adopt(root: Object3D, castShadow: (mesh: Mesh) => boolean = castsShadow): void {
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = castShadow(obj);
      obj.receiveShadow = true;
      // 河的水面：匯出後 thing_river 是外面一層空群組，網格本身改了名，只有材質還叫 river_water
      const isRiver =
        obj.name === 'thing_river' ||
        obj.parent?.name === 'thing_river' ||
        (!Array.isArray(obj.material) && obj.material.name === 'river_water');
      obj.material = this.convert(obj.material, !!obj.geometry.attributes['color']);
      if (isRiver) this.water(obj);
    });
  }

  /**
   * 河的水面（Blender 裡叫 thing_river，頂點色是中間深、邊上淺、陡的地方泛白）：
   * 半透明、很光滑，才看得到河床的碎石；不投影，也不被自己的影子蓋住
   */
  private water(mesh: Mesh): void {
    const src = mesh.material as MeshStandardMaterial;
    const m = new MeshStandardMaterial({
      color: src.color,
      vertexColors: true,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    m.name = 'river_water';
    // 水會流：水面網格的 UV 是 (橫跨河面, 往下游每 6 公尺加 1)，片段著色器讓亮暗相間的水紋往下游移動。
    // 只多一條 sin 運算，整條河一個網格，效能可以忽略；沒有 UV 的模型就是靜止的水
    m.onBeforeCompile = (shader) => {
      shader.uniforms['uFlow'] = this.flowTime;
      shader.uniforms['uNight'] = this.nightMix;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFlowUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlowUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vFlowUv;
          uniform float uFlow;
          uniform float uNight;
          float rvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float rvNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(rvHash(i), rvHash(i + vec2(1.0, 0.0)), u.x),
                       mix(rvHash(i + vec2(0.0, 1.0)), rvHash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          // 水紋：兩層不同大小的雜訊
          float rvRipple(vec2 p) { return rvNoise(p) * 0.6 + rvNoise(p * 2.3 + 7.0) * 0.4; }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // 河面的座標（公尺）：橫跨約 7 公尺、沿河 v 每 6 公尺加 1
          float rvU = vFlowUv.x;
          float rvEdge = min(rvU, 1.0 - rvU) * 2.0; // 岸邊 0、河中央 1
          // glTF 的 v 軸跟 Blender 相反（匯出時 v 被翻成 1 - v），所以往下游是 v 變小的方向
          vec2 rvP = vec2(rvU * 7.0, -vFlowUv.y * 6.0);
          // 流向圖（兩個相位交錯，每個相位在重設的那一刻權重是 0，才不會看起來倒帶）：水紋順著河往下游推，每個相位推一段就淡出、換另一個相位接手，不會重複也不會拉長
          float rvT = uFlow * 0.28;
          float rvT1 = fract(rvT);
          float rvT2 = fract(rvT + 0.5);
          float rvW = abs(1.0 - 2.0 * rvT1);
          float rvR = mix(rvRipple(rvP * 0.8 - vec2(0.0, rvT1 * 3.2)), rvRipple(rvP * 0.8 + vec2(3.1, -rvT2 * 3.2)), rvW);
          // 水紋讓水色亮暗起伏，亮點是細碎的反光
          diffuseColor.rgb *= 0.93 + rvR * 0.16;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.74, 0.95, rvR) * 0.12);
          // 岸邊：水越淺越透明，貼岸一圈碎碎的泡沫（跟海邊同一種）
          float rvLace = smoothstep(0.34, 0.66, rvNoise(rvP * 2.4 + vec2(0.0, -uFlow * 0.7)) * 0.6 + rvNoise(rvP * 5.1 - vec2(0.0, uFlow * 0.5)) * 0.4);
          float rvFoam = (1.0 - smoothstep(0.04, 0.3, rvEdge)) * rvLace;
          float rvVa = clamp(diffuseColor.a / 0.8, 0.0, 1.0);
          // 河口：頂點透明度三次方淡出，接進海
          diffuseColor.a = 0.8 * pow(rvVa, 1.6) * smoothstep(0.0, 0.22, rvEdge);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), rvFoam * 0.85 * rvVa);
          diffuseColor.a = max(diffuseColor.a, rvFoam * 0.7 * pow(rvVa, 1.6));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // 晚上跟海一樣自己亮一點，不然河比海暗一圈
          totalEmissiveRadiance += diffuseColor.rgb * 0.9 * uNight;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          // 水紋的小起伏：用水紋高度的螢幕導數歪一下法線，光線才會在水面上閃
          vec2 rvSlope = vec2(dFdx(rvR), dFdy(rvR));
          normal = normalize(normal + vec3(clamp(rvSlope * 14.0, -0.5, 0.5), 0.0));`,
        );
    };
    mesh.material = m;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // 比海先畫：水面在河口低於海面時，海面（岸上透明、但會寫深度）才不會把河水尖端切掉；海再蓋上去，水就自然融進海
    mesh.renderOrder = -1;
  }

  /** 每一格呼叫：讓河水流動 */
  update(t: number): void {
    this.flowTime.value = t;
  }

  /** 白天晚上：天光、陽光、發光材質、霓虹 */
  apply(night: boolean, hemi: HemisphereLight, sun: DirectionalLight): void {
    const l = LIGHT[night ? 'night' : 'day'];
    hemi.color.set(l.sky);
    hemi.groundColor.set(l.ground);
    hemi.intensity = l.hemi;
    sun.color.set(l.sun);
    sun.intensity = l.sunI;
    for (const g of this.glows) {
      g.material.emissive.copy(night && g.nightColor ? g.nightColor : g.base);
      g.material.emissiveIntensity = night ? g.night : g.day;
    }
    this.nightMix.value = night ? 1 : 0;
    this.neon.setNight(night);
  }

  /**
   * glTF 給的 PBR 材質重建一份乾淨的：保留顏色與粗糙度、不要金屬感；
   * 自發光交給 apply 依白天晚上調整（見 GLOW）。
   * 有貼圖的（Quaternius 的樹）留著貼圖；透明裁切的（葉子、花瓣）兩面都畫，陰影也照葉子的形狀
   */
  private convert(src: Material | Material[], vertexColors: boolean): MeshStandardMaterial {
    const s = (Array.isArray(src) ? src[0] : src) as MeshStandardMaterial;
    const hit = this.converted.get(s);
    if (hit) return hit;
    const cutout = s.alphaTest > 0;
    const m = new MeshStandardMaterial({
      color: s.color,
      map: s.map,
      vertexColors,
      roughness: s.roughness,
      metalness: 0,
      alphaTest: cutout ? 0.5 : 0,
      side: cutout ? DoubleSide : s.side,
    });
    m.name = s.name;
    const rule = this.neon.adopt(m) ? undefined : GLOW.find(([re]) => re.test(s.name));
    if (rule) {
      const [, nightColor, day, night] = rule;
      this.glows.push({
        material: m,
        day,
        night,
        base: s.color.clone(),
        nightColor: nightColor ? new Color(nightColor) : null,
      });
    }
    s.dispose();
    this.converted.set(s, m);
    return m;
  }
}
