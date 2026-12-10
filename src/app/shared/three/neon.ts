import { Color, type MeshStandardMaterial, type PointLight } from 'three';

/**
 * 霓虹燈：材質名稱是 neon_<色碼>（見 tools/blender/kit.py 的 neon）。
 * - 白天：不亮，就是淡淡的玻璃管
 * - 晚上：用色碼發光，shader 讓燈管中心偏白、沿著燈管有微微流動的亮度；
 *   每根燈管各自閃爍（嗡嗡的抖動、偶爾暗一下、接觸不良的連閃），旁邊的燈光跟著一起閃
 */
export const NEON_NAME = /^neon_([0-9a-f]{6})$/;

const NIGHT_INTENSITY = 1.3;

interface Tube {
  material: MeshStandardMaterial;
  seed: number;
  level: { value: number };
}

export class Neon {
  private readonly tubes: Tube[] = [];
  private readonly time = { value: 0 };
  private night = false;
  private light: { obj: PointLight; seed: number; max: number } | null = null;

  /** 是霓虹材質就接手（設定發光顏色、裝上 shader），回傳有沒有接手 */
  adopt(material: MeshStandardMaterial): boolean {
    const hex = NEON_NAME.exec(material.name)?.[1];
    if (!hex) return false;
    const tube: Tube = { material, seed: seedOf(hex), level: { value: 1 } };
    material.emissive = new Color(`#${hex}`);
    material.emissiveIntensity = 0;
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uNeonTime'] = this.time;
      shader.uniforms['uNeonLevel'] = tube.level;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNeonPos;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvNeonPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vNeonPos;\nuniform float uNeonTime;\nuniform float uNeonLevel;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // 正對鏡頭的燈管中心偏白，邊緣保留顏色
          float core = pow(max(dot(normalize(normal), vec3(0.0, 0.0, 1.0)), 0.0), 2.0);
          float glow = length(totalEmissiveRadiance);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(glow * 0.75), core * 0.18);
          // 沿著燈管慢慢流動的亮度
          float shimmer = 0.88 + 0.12 * sin(vNeonPos.y * 7.0 + vNeonPos.x * 3.0 - uNeonTime * 2.5);
          totalEmissiveRadiance *= shimmer * uNeonLevel;`,
        );
    };
    // 每根燈管的 shader 一樣，只有 uniform 不同：共用編譯結果
    material.customProgramCacheKey = () => 'neon';
    this.tubes.push(tube);
    return true;
  }

  /** 招牌旁邊打在地上的燈光，跟著某一色的燈管一起閃 */
  addLight(light: PointLight, hex: string, max: number): void {
    this.light = { obj: light, seed: seedOf(hex), max };
  }

  setNight(night: boolean): void {
    this.night = night;
    for (const t of this.tubes) t.material.emissiveIntensity = night ? NIGHT_INTENSITY : 0;
    this.applyLight(1);
  }

  /** 每格呼叫一次。沒呼叫（減少動態）時燈管就穩定地亮著，不閃 */
  update(t: number): void {
    this.time.value = t;
    for (const tube of this.tubes) tube.level.value = flicker(t, tube.seed);
    if (this.light) this.applyLight(flicker(t, this.light.seed));
  }

  private applyLight(level: number): void {
    if (this.light) this.light.obj.intensity = this.night ? this.light.max * level : 0;
  }
}

function seedOf(hex: string): number {
  return (parseInt(hex, 16) % 997) / 997;
}

function hash(n: number): number {
  const x = Math.sin(n) * 43758.5453;
  return x - Math.floor(x);
}

/** 一根燈管在時間 t 的亮度（0～1） */
function flicker(t: number, seed: number): number {
  const slot = Math.floor(t * 8 + seed * 5);
  const r = hash(slot * 1.7 + seed * 31);
  if (r > 0.985) return Math.floor(t * 30) % 2 ? 1 : 0.1; // 接觸不良：一陣連閃
  if (r > 0.95) return 0.15; // 整根暗一下
  return 0.92 + 0.08 * Math.sin(t * 50 + seed * 7); // 平常：嗡嗡的小抖動
}
