import {
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import { signedDistance, type XZ } from './geometry';

/**
 * 海的顏色：[離海岸線多遠, 顏色, 不透明度]。淺的地方半透明，看得到水底的沙；
 * 最外圈淡出，接上沒打光的背景色，才不會看到一條交界線
 */
const SEA_RAMP = {
  day: [
    [0.6, '#ffffff', 0.9],
    [1.3, '#9be8dc', 0.55],
    [4, '#5cc9d3', 0.78],
    [9, '#3aa9cc', 1],
    [13, '#2f97c2', 1],
    [17, '#2f97c2', 0],
  ],
  night: [
    [0.6, '#9fb8d8', 0.75],
    [1.3, '#2f6f8c', 0.6],
    [4, '#20506f', 0.85],
    [9, '#183c5c', 1],
    [13, '#132f4c', 1],
    [17, '#132f4c', 0],
  ],
} as const;

/**
 * 海：島附近一張細的網格，頂點跟著時間起伏；更遠的地方交給海底那一大片、背景色和霧。
 * 四道不同方向、不同長短的浪疊在一起，離岸越遠浪越大；靠岸的地方有一條條白浪往沙灘推，
 * 岸邊的白邊跟著潮水一進一退。葉山的島和出海騎車的島共用
 */
export class Sea {
  /** 會動的海面 */
  readonly surface: Mesh<PlaneGeometry, MeshStandardMaterial>;
  /** 遠方：比地形最低處還低的一大片，才不會擋住淺水區底下的沙 */
  readonly floor: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly dist: Float32Array;
  private readonly time = { value: 0 };
  /** 浪花的顏色（晚上暗一點） */
  private readonly foam = { value: new Color('#ffffff') };
  /** 海面閃光的強度（晚上是月光，弱一點） */
  private readonly glint = { value: 0.8 };

  /**
   * @param outline 海岸線
   * @param size 會動的海面有多大（正方形邊長，以原點為中心）
   * @param segments 每邊切幾格（約 0.4 一格浪才圓滑）
   */
  constructor(outline: XZ[], size: number, segments: number) {
    const geo = new PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2);
    const pos = geo.attributes['position'];
    this.dist = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.dist[i] = -signedDistance(pos.getX(i), pos.getZ(i), outline);
    }
    geo.setAttribute('color', new BufferAttribute(new Float32Array(pos.count * 4), 4));
    geo.setAttribute('aDist', new BufferAttribute(this.dist, 1));
    const material = new MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      roughness: 0.3,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uTime'] = this.time;
      shader.uniforms['uFoam'] = this.foam;
      shader.uniforms['uGlint'] = this.glint;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          attribute float aDist;
          varying float vDist;
          varying vec2 vXZ;
          // 一道浪：方向 d、波數 k、速度 w、高度 a。回傳 (高度, 對 x 的斜率, 對 z 的斜率)
          vec3 wave(vec2 p, vec2 d, float k, float w, float a) {
            float ph = dot(p, normalize(d)) * k + uTime * w;
            return vec3(sin(ph) * a, normalize(d) * cos(ph) * a * k);
          }
          vec3 sea(vec2 p, float dist) {
            vec3 h = wave(p, vec2(1.0, 0.2), 0.55, 1.1, 0.075)
                   + wave(p, vec2(0.3, 1.0), 0.45, 0.8, 0.065)
                   + wave(p, vec2(-0.7, 0.7), 1.1, 1.7, 0.035)
                   + wave(p, vec2(0.8, -0.6), 1.7, 2.4, 0.018);
            // 淺水浪小、外海浪大
            return h * mix(0.55, 1.5, smoothstep(0.5, 9.0, dist));
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 sw = sea(position.xz, aDist);
          vec3 objectNormal = normalize(vec3(-sw.y, 1.0, -sw.z));`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.y += sw.x;
          vDist = aDist;
          vXZ = position.xz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform vec3 uFoam;
          uniform float uGlint;
          varying float vDist;
          varying vec2 vXZ;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // 一條條往岸邊推的白浪，斷斷續續的，離岸越遠越淡
          float lines = smoothstep(0.7, 1.0, sin(vDist * 2.6 + uTime * 1.6));
          float breakup = smoothstep(-0.2, 0.6, sin(vXZ.x * 0.9 + vXZ.y * 0.6 + uTime * 0.4)
                                              * sin(vXZ.x * -0.5 + vXZ.y * 1.1 - uTime * 0.3));
          float foam = lines * breakup * (1.0 - smoothstep(1.0, 5.0, vDist)) * 0.9;
          // 岸邊的白邊：跟著潮水一進一退，每一段的節奏不太一樣
          float tide = 0.55 + 0.4 * sin(uTime * 0.9 + vXZ.x * 0.25 + vXZ.y * 0.2);
          foam = max(foam, (1.0 - smoothstep(tide - 0.25, tide, vDist)) * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, foam);
          diffuseColor.a = max(diffuseColor.a, foam);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // 外海零星閃一下的陽光：兩組斜斜交錯的波紋重疊到最高點才亮，再用一層慢慢飄的大斑塊決定哪裡會閃
          float glint = pow(max(0.0, sin(vXZ.x * 2.3 + vXZ.y * 0.9 + uTime * 1.9)
                                   * sin(vXZ.x * -0.8 + vXZ.y * 2.1 - uTime * 1.4)), 60.0);
          float patches = smoothstep(0.55, 1.0, sin(vXZ.x * 0.31 + vXZ.y * 0.23 + uTime * 0.25)
                                              * sin(vXZ.x * -0.19 + vXZ.y * 0.37 - uTime * 0.2));
          totalEmissiveRadiance += uFoam * glint * patches * smoothstep(3.0, 7.0, vDist) * uGlint;`,
        );
    };
    this.surface = new Mesh(geo, material);
    this.surface.receiveShadow = true;

    this.floor = new Mesh(
      new PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2),
      new MeshBasicMaterial(),
    );
    this.floor.position.y = -3;
  }

  update(t: number): void {
    this.time.value = t;
  }

  /** 依白天晚上重新上色。回傳外海的顏色：場景拿去當背景和霧的顏色 */
  paint(night: boolean): Color {
    const ramp = SEA_RAMP[night ? 'night' : 'day'].map(
      ([d, c, a]) => [d, new Color(c), a] as const,
    );
    const colors = this.surface.geometry.attributes['color'] as BufferAttribute;
    const c = new Color();
    for (let i = 0; i < this.dist.length; i++) {
      const d = this.dist[i];
      let k = ramp.findIndex(([rd]) => rd >= d);
      if (k === -1) k = ramp.length - 1;
      const [d1, c1, a1] = ramp[Math.max(0, k - 1)];
      const [d2, c2, a2] = ramp[k];
      const f = d2 === d1 ? 1 : Math.min(1, Math.max(0, (d - d1) / (d2 - d1)));
      c.copy(c1).lerp(c2, f);
      colors.setXYZW(i, c.r, c.g, c.b, a1 + (a2 - a1) * f);
    }
    colors.needsUpdate = true;

    this.foam.value.set(night ? '#a9c4e4' : '#ffffff');
    this.glint.value = night ? 0.35 : 0.8;
    const deep = ramp[ramp.length - 1][1];
    this.floor.material.color.copy(deep);
    return deep.clone();
  }
}
