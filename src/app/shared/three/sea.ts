import {
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { signedDistance, type XZ } from './geometry';

/**
 * 海的顏色。ramp：[離海岸線多遠, 顏色, 不透明度]。淺的地方半透明，看得到水底的沙；
 * 最外圈淡出，接上海底那一大片。far：更遠的外海，越遠越深，海才有層次（俯看的島拿它當背景和霧；
 * 出海騎車拿它接天空在地平線以下那半）。
 * ripple：外海一小撇一小撇的波光；glade：晚上月亮在海面拖出來的那條光
 */
const SEA = {
  day: {
    ramp: [
      [0.6, '#ffffff', 0.9],
      [1.3, '#a6efe2', 0.55],
      [4, '#4cd0d6', 0.8],
      [9, '#2a9fd2', 1],
      [13, '#1f88c8', 1],
      [17, '#1f88c8', 0],
    ],
    far: '#13609f',
    foam: '#ffffff',
    ripple: '#e4f8ff',
    rippleAmount: 0.4,
    glint: 0.8,
    glade: 0,
    selfLit: 0,
  },
  night: {
    ramp: [
      [0.6, '#cfe6ff', 0.85],
      [1.3, '#3f93a8', 0.6],
      [4, '#2a6d8e', 0.85],
      [9, '#1f5580', 1],
      [13, '#1b4a76', 1],
      [17, '#1b4a76', 0],
    ],
    far: '#0d2a50',
    foam: '#d4e6ff',
    ripple: '#bcd6ff',
    rippleAmount: 0.45,
    glint: 0.5,
    glade: 1,
    selfLit: 0.95,
  },
} as const;

/**
 * 晚上月亮的方向（從海面往月亮）：掛在島的後面，月光才會從畫面上方一路灑過來。
 * 場景晚上的平行光也要擺在這個方向，影子才會跟海上的月光對得起來
 */
export const MOON = new Vector3(0.15, 0.55, -1).normalize();

/**
 * 外海的波光：把海面切成一格一格，每格放一撇扁扁的亮點，各自慢慢亮起、暗掉，整片緩緩往一邊漂。
 * 兩種大小疊起來才不會看出格子。海面和海底那一大片共用，兩邊的波光才接得起來
 */
const RIPPLE_GLSL = `
  float seaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float seaDash(vec2 p, float t, float cell) {
    p = p / cell + vec2(t * 0.06, t * 0.02);
    vec2 id = floor(p);
    float h = seaHash(id);
    float h2 = seaHash(id + 17.0);
    vec2 d = fract(p) - 0.5 - (vec2(h, h2) - 0.5) * 0.5;
    float life = pow(0.5 + 0.5 * sin(t * (0.5 + h * 0.7) + h2 * 6.283), 3.0);
    float r = length(d * vec2(1.0, 4.0));
    return (1.0 - smoothstep(0.08, 0.2, r)) * life * step(0.6, h2);
  }
  float seaRipple(vec2 p, float t) {
    return max(seaDash(p, t, 2.4), seaDash(p + 7.3, t * 1.2, 4.1) * 0.8);
  }
  // 月光：從鏡頭看過去，海面反射剛好對到月亮的地方最亮
  float seaGlade(vec3 world, vec3 moon) {
    vec3 view = normalize(world - cameraPosition);
    return pow(max(dot(reflect(view, vec3(0.0, 1.0, 0.0)), moon), 0.0), 40.0);
  }
`;

/**
 * 遠方（片段著色器的最後一步，取代 three 的 fog_fragment）：
 * 斜斜看出去的海面映著天光，越貼近海平線越亮；霧最多只吃掉 uHaze 成，海才一直比天空深一階
 */
const DISTANCE_GLSL = `
  vec3 seaView = normalize(vWorld - cameraPosition);
  float seaSheen = pow(1.0 - abs(seaView.y), 8.0) * uSheen;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, seaSheen);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * uHaze);
  #endif
`;

/**
 * 海：島附近一張細的網格，頂點跟著時間起伏；更遠的地方交給海底那一大片、背景色和霧。
 * 四道不同方向、不同長短的浪疊在一起，離岸越遠浪越大；靠岸的地方有一條條白浪往沙灘推，
 * 岸邊的白邊跟著潮水一進一退。外海越遠越深，上面一撇一撇的波光；晚上多一條月光。
 * 葉山的島和出海騎車的島共用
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
  /** 波光的顏色和多明顯 */
  private readonly ripple = { value: new Color('#ffffff') };
  private readonly rippleAmount = { value: 0.5 };
  /** 晚上海面自己亮一點：不然吃了暗暗的月光，會比遠方不打光的那片暗一圈 */
  private readonly selfLit = { value: 0 };
  /** 月光那條路有多亮（白天 0） */
  private readonly glade = { value: 0 };
  /** 外海：從接上海面的地方，到很遠的地方 */
  private readonly near = { value: new Color() };
  private readonly far = { value: new Color() };
  /** 霧最多吃掉遠方幾成（1 是全部吃掉） */
  private readonly haze = { value: 1 };
  /** 映在海面上的天光：顏色、多明顯（0 是沒有） */
  private readonly sky = { value: new Color() };
  private readonly sheen = { value: 0 };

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
      // 霧一點：太亮滑的話，浪的斜面會把月亮反射成一條條梳子狀的光，而且只在近海這圈才有，
      // 到外海就被切掉。月光改由 seaGlade 自己畫，近海和外海才接得起來
      roughness: 0.85,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uTime'] = this.time;
      shader.uniforms['uFoam'] = this.foam;
      shader.uniforms['uGlint'] = this.glint;
      shader.uniforms['uRipple'] = this.ripple;
      shader.uniforms['uRippleAmount'] = this.rippleAmount;
      shader.uniforms['uSelfLit'] = this.selfLit;
      shader.uniforms['uGlade'] = this.glade;
      shader.uniforms['uMoon'] = { value: MOON };
      shader.uniforms['uHaze'] = this.haze;
      shader.uniforms['uSky'] = this.sky;
      shader.uniforms['uSheen'] = this.sheen;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          attribute float aDist;
          varying float vDist;
          varying vec2 vXZ;
          varying vec3 vWorld;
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
          vXZ = position.xz;
          vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform vec3 uFoam;
          uniform float uGlint;
          uniform vec3 uRipple;
          uniform float uRippleAmount;
          uniform float uSelfLit;
          uniform float uGlade;
          uniform vec3 uMoon;
          uniform float uHaze;
          uniform vec3 uSky;
          uniform float uSheen;
          varying float vDist;
          varying vec2 vXZ;
          varying vec3 vWorld;
          ${RIPPLE_GLSL}`,
        )
        .replace('#include <fog_fragment>', DISTANCE_GLSL)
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
          // 離岸一段距離才開始有波光
          // 離岸一段距離才開始有波光；月光那條路上特別多（跟外海同一套算法）
          float glade = seaGlade(vWorld, uMoon) * uGlade;
          float rip = seaRipple(vXZ, uTime) * smoothstep(3.0, 8.0, vDist) * (uRippleAmount + glade * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRipple, min(rip, 1.0));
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
          totalEmissiveRadiance += uFoam * glint * patches * smoothstep(3.0, 7.0, vDist) * uGlint;
          totalEmissiveRadiance += diffuseColor.rgb * uSelfLit;
          totalEmissiveRadiance += uRipple * seaGlade(vWorld, uMoon) * uGlade * 0.12;`,
        );
    };
    this.surface = new Mesh(geo, material);
    this.surface.receiveShadow = true;

    // 外海的漸層從海面淡出的地方開始，往外一路變深
    const shore = Math.max(...outline.map(([x, z]) => Math.hypot(x, z)));
    const floorMaterial = new MeshBasicMaterial();
    floorMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uTime: this.time,
        uNear: this.near,
        uFar: this.far,
        uRipple: this.ripple,
        uRippleAmount: this.rippleAmount,
        uGlade: this.glade,
        uMoon: { value: MOON },
        uFrom: { value: shore + 12 },
        uTo: { value: shore + 12 + size },
        uHaze: this.haze,
        uSky: this.sky,
        uSheen: this.sheen,
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform vec3 uNear;
          uniform vec3 uFar;
          uniform vec3 uRipple;
          uniform float uRippleAmount;
          uniform float uGlade;
          uniform vec3 uMoon;
          uniform float uFrom;
          uniform float uTo;
          uniform float uHaze;
          uniform vec3 uSky;
          uniform float uSheen;
          varying vec3 vWorld;
          ${RIPPLE_GLSL}`,
        )
        .replace('#include <fog_fragment>', DISTANCE_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 p = vWorld.xz;
          float k = smoothstep(uFrom, uTo, length(p));
          // 大片大片、慢慢飄的明暗，外海才不會像一張色紙
          float swell = sin(p.x * 0.05 + uTime * 0.05) * sin(p.y * 0.07 - uTime * 0.04);
          vec3 col = mix(uNear, uFar, k) * (1.0 + swell * 0.06);
          // 月光：從鏡頭看過去，海面反射剛好對到月亮的地方最亮，波光也在那裡特別多
          float glade = seaGlade(vWorld, uMoon) * uGlade;
          col += uRipple * glade * 0.12;
          float rip = seaRipple(p, uTime) * (uRippleAmount + glade * 2.0) * (1.0 - k * 0.6);
          diffuseColor.rgb = mix(col, uRipple, min(rip, 1.0));`,
        );
    };
    this.floor = new Mesh(new PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), floorMaterial);
    this.floor.position.y = -3;
  }

  /**
   * 遠方的樣子（出海騎車平平看出去才需要；葉山的島是俯看，維持預設）。
   * @param haze 霧最多吃掉遠方幾成
   * @param sky 映在海面上的天光顏色
   * @param sheen 天光多明顯（0 是沒有）
   */
  setDistance(haze: number, sky: Color, sheen: number): void {
    this.haze.value = haze;
    this.sky.value.copy(sky);
    this.sheen.value = sheen;
  }

  update(t: number): void {
    this.time.value = t;
  }

  /** 依白天晚上重新上色。回傳外海最遠處的顏色，場景拿去當背景和霧 */
  paint(night: boolean): { far: Color } {
    const look = SEA[night ? 'night' : 'day'];
    const ramp = look.ramp.map(([d, c, a]) => [d, new Color(c), a] as const);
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

    this.foam.value.set(look.foam);
    this.glint.value = look.glint;
    this.ripple.value.set(look.ripple);
    this.rippleAmount.value = look.rippleAmount;
    this.glade.value = look.glade;
    this.selfLit.value = look.selfLit;
    this.near.value.copy(ramp[ramp.length - 1][1]);
    this.far.value.set(look.far);
    return { far: this.far.value.clone() };
  }
}
