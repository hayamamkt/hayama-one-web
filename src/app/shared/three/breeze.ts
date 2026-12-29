import type { Material, Object3D, WebGLProgramParametersWithUniforms } from 'three';
import { Color, Mesh, MeshStandardMaterial, Vector2, Vector3, Vector4, type Texture } from 'three';

/**
 * 哪些植物跟著風擺、彎多少（材質名稱 → bend，見 sway）。
 * 花叢的花瓣（Flowers）和莖葉（Bush_Leaves）要一樣，花才不會跟莖分家；灌木也用 Bush_Leaves，它高，所以彎得多
 * 但 bend 不能大。
 * 樹很高（6～8 公尺，彎的量跟高度平方成正比），bend 要小很多：樹冠大約晃 20～30 公分。
 * 樹皮（樹幹）和葉子要同一個 bend，樹冠才不會跟樹幹分家
 */
const BEND: [RegExp, number][] = [
  [/^usn_Grass/, 0.5],
  [/^usn_Flowers/, 0.25],
  [/^usn_Bush_Leaves/, 0.25],
  [/^usn_(Normal|Birch|Maple|Pine|Palm)Tree_/, 0.005],
];

/**
 * 島上的風（著色器版）：地面、草叢、花叢、整片草皮都吹同一陣風，全在顯示卡上算，不用每幀動 CPU。
 * 跟向日葵、稻草人那套（pages/island/three/wind.ts）同一個節奏：從 -x 往 +x 吹，強弱慢慢變、偶爾一陣大的。
 *
 * - ground(地形材質)：綠色的地面加上深淺斑塊、細細的草點，還有一波波掃過去的「草浪」，遠遠看就像整片草被風吹
 * - sway(植物材質, 彎多少)：GPU instancing 的草叢、花叢、樹從根部（每個分身的原點）跟著風彎，越高的地方彎越多
 * - 草皮（meadow.ts）的草葉也用這裡的 BREEZE_GLSL
 */
export class Breeze {
  /** 所有材質共用這兩個 uniform：update 一次，全部一起動 */
  readonly uniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new Vector2(1, 0.25).normalize() },
    // 草皮（turf.ts）鋪上去之後由 Grassland 填：地面照遮罩換成草根的顏色，草縫才看起來深
    uTurfMask: { value: null as Texture | null },
    uTurfBox: { value: new Vector4(0, 0, 1, 1) },
    /** 草皮底下的綠色地面乘多少（每個色頻各自乘：地面的綠 → 草根的顏色） */
    uTurfRoot: { value: new Vector3(1, 1, 1) },
    /** 沒鋪草皮的綠色空地（建築、腳踏車旁邊）乘多少：要跟遠遠看的草皮差不多，才不會亮一截、綠得不一樣 */
    uGroundOpen: { value: new Vector3(1, 1, 1) },
    /** 沙草交界附近用的沙色、草地綠（Blender 蓋島時 sand／sand2、grass／grass2 的中間） */
    uSandFlat: { value: new Color('#EAD6A2') },
    uGrassFlat: { value: new Color('#84BF69') },
    /** 海邊落差的岩壁貼的石頭紋（Rocks.png，IslandSkin 載好後填）；沒填就只有頂點色 */
    uRockMap: { value: null as Texture | null },
    uRockOn: { value: 0 },
  };

  update(t: number): void {
    this.uniforms.uTime.value = t;
  }

  /** 島：地形加花紋，草叢、花叢、灌木跟著風擺（每個材質只改一次） */
  adopt(...roots: Object3D[]): void {
    const done = new Set<Material>();
    for (const root of roots)
      root.traverse((obj) => {
        if (!(obj instanceof Mesh) || !(obj.material instanceof MeshStandardMaterial)) return;
        const m = obj.material;
        if (done.has(m)) return;
        done.add(m);
        // 模型壓縮過後，地形網格會被改名（例如 mesh_72），只剩外面的群組和材質還叫 terrain，所以也看材質名字
        if (obj.name === 'terrain' || m.name === 'terrain') this.ground(m);
        const bend = BEND.find(([re]) => re.test(m.name))?.[1];
        if (bend) this.sway(m, bend);
      });
  }

  /** 地形：只有綠色（草地）的地方加花紋，沙灘、路肩、岩壁不動 */
  ground(material: MeshStandardMaterial): void {
    this.patch(material, (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;\nvarying vec3 vGroundPos;\nvarying vec3 vGroundN;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvGroundPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGroundXZ = vGroundPos.xz;\nvGroundN = mat3(modelMatrix) * objectNormal;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec2 vGroundXZ;\nvarying vec3 vGroundPos;\nvarying vec3 vGroundN;\nuniform sampler2D uRockMap;\nuniform float uRockOn;\nuniform sampler2D uTurfMask;\nuniform vec4 uTurfBox;\nuniform vec3 uTurfRoot;\nuniform vec3 uGroundOpen;\nuniform vec3 uSandFlat;\nuniform vec3 uGrassFlat;\n${BREEZE_GLSL}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            vec2 p = vGroundXZ;
            vec4 mask = texture2D(uTurfMask, (p - uTurfBox.xy) / uTurfBox.z);
            // 沙草交界：頂點 0.6 公尺一個，頂點色在三角形裡漸變，交界會變成一排鋸齒。
            // 改照遮罩的 B（0.5 是交界、往沙灘變大）每個像素自己決定是沙還是草，交界跟著真的海岸曲線走，
            // 再加一點雜訊讓它彎彎的。交界附近被頂點色混到的那一圈，換回純的沙色、草色
            float wiggle = (vnoise(p * 1.3) - 0.5) * 0.08;
            float sandW = smoothstep(0.47, 0.53, mask.b + wiggle);
            float shoreband = smoothstep(0.1, 0.2, mask.b) * (1.0 - smoothstep(0.8, 0.9, mask.b));
            float gr = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);  // 線性色彩：沙約 -0.14、草約 +0.29
            shoreband *= smoothstep(0.04, 0.09, abs(gr));
            // 海邊落差的岩壁（Blender 蓋島時把岩石色的綠色頻道墊高 0.03 當暗號）：從三個方向投 Rocks.png，
            // 乘上頂點色的亮度，壁面才有明暗；山上的岩石、雪的 gr 不在這個範圍，不受影響
            float cliffW = uRockOn * smoothstep(0.012, 0.02, gr) * (1.0 - smoothstep(0.045, 0.055, gr))
                        * (1.0 - smoothstep(0.55, 0.8, abs(normalize(cross(dFdx(vGroundPos), dFdy(vGroundPos))).y)));  // 用面的真實斜度（頂點法線被周圍抹平了）；要夠陡才算壁；草地和沙灘交界的顏色也會經過這個範圍，平地不能算
            if (cliffW > 0.0) {
              vec3 an = pow(abs(normalize(vGroundN)), vec3(4.0));
              an /= (an.x + an.y + an.z);
              vec3 rk = texture2D(uRockMap, vGroundPos.zy * 0.2).rgb * an.x
                      + texture2D(uRockMap, vGroundPos.xz * 0.2).rgb * an.y
                      + texture2D(uRockMap, vGroundPos.xy * 0.2).rgb * an.z;
              diffuseColor.rgb = mix(diffuseColor.rgb, rk * (diffuseColor.r * 3.2), cliffW);
            }  // 灰色的岩壁（gr 接近 0）不是沙也不是草，別被換成草色（海邊的岩壁會落在交界帶裡）
            vec3 grassSide = mix(uGrassFlat, diffuseColor.rgb, smoothstep(0.2, 0.26, gr));
            vec3 sandSide = mix(uSandFlat, diffuseColor.rgb, 1.0 - smoothstep(-0.13, -0.09, gr));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(grassSide, sandSide, sandW), shoreband);
            vec3 c = diffuseColor.rgb;
            float grassy = smoothstep(0.08, 0.2, c.g - max(c.r, c.b));
            float patches = vnoise(p * 0.16) * 0.6 + vnoise(p * 0.55) * 0.4;  // 一塊塊深淺
            float speck = vnoise(p * 6.0);                                     // 細細的草點
            float wave = breezeWave(p, uTime);                                 // 草浪：被吹彎的地方亮一點
            float k = 0.86 + 0.18 * patches + 0.1 * speck + 0.09 * wave;
            diffuseColor.rgb *= mix(1.0, k, grassy);
            // 換顏色只看「是不是綠的」（比上面的寬鬆），沙灘、路不動：
            // 草皮底下換成草根的顏色，沒鋪草皮的空地換成草皮整體的顏色（沒有草皮的島兩個都是 1，不變）
            float turf = mask.r;
            vec3 tint = mix(uGroundOpen, uTurfRoot, turf);
            diffuseColor.rgb *= mix(vec3(1.0), tint, smoothstep(0.03, 0.1, c.g - max(c.r, c.b)));
          }`,
        );
    });
  }

  /**
   * 草叢、花叢：每個分身的原點是根，高出根 h 公尺的地方往風吹的方向偏 bend × h²（根不動、越上面彎越多）。
   * 影子照原本的形狀（沒跟著擺），從遠處看不出來
   */
  sway(material: MeshStandardMaterial, bend: number): void {
    this.patch(material, (shader) => {
      shader.uniforms['uBend'] = { value: bend };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uBend;\n${BREEZE_GLSL}`)
        .replace(
          '#include <project_vertex>',
          `vec4 swayPos = vec4(transformed, 1.0);
          vec3 swayRoot = vec3(0.0);
          #ifdef USE_INSTANCING
            swayPos = instanceMatrix * swayPos;
            swayRoot = instanceMatrix[3].xyz;
          #endif
          swayPos = modelMatrix * swayPos;
          swayRoot = (modelMatrix * vec4(swayRoot, 1.0)).xyz;
          float swayH = max(swayPos.y - swayRoot.y, 0.0);
          swayPos.xz += breeze(swayRoot.xz, uTime) * uBend * swayH * swayH;
          vec4 mvPosition = viewMatrix * swayPos;
          gl_Position = projectionMatrix * mvPosition;`,
        );
    });
  }

  private patch(
    material: Material,
    edit: (shader: WebGLProgramParametersWithUniforms) => void,
  ): void {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      edit(shader);
    };
    material.needsUpdate = true;
  }
}

/**
 * 風的 GLSL（要先宣告 uniform uTime、uWindDir；Breeze 的材質會自動帶上）。
 * - vnoise：平滑的 2D 雜訊（0～1）
 * - breezeWave：一波波往下風處走的浪（-1～1），地面的草浪和草葉的擺動對得起來
 * - breeze：這裡、這時候的風（往哪吹、多大），陣風跟 wind.ts 的公式一樣
 */
export const BREEZE_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
float breezeHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(breezeHash(i), breezeHash(i + vec2(1.0, 0.0)), u.x),
             mix(breezeHash(i + vec2(0.0, 1.0)), breezeHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float breezeWave(vec2 p, float t) {
  return sin(dot(p, uWindDir) * 0.3 - t * 1.6 + vnoise(p * 0.04) * 5.0);
}
vec2 breeze(vec2 p, float t) {
  float gust = 0.65 + 0.25 * sin(t * 0.45) + 0.15 * sin(t * 1.3 + 1.0);
  float wave = 0.5 + 0.5 * breezeWave(p, t);
  float flutter = 0.2 * sin(t * 3.3 + p.x * 1.7 + p.y * 1.3);
  return uWindDir * gust * (0.3 + 0.7 * wave + flutter);
}
`;
