import {
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Vector4,
} from 'three';
import { signedDistance, type XZ } from './geometry';
import { MOUTH_GLSL, mouthUniforms, type RiverMouth } from './river-mouth';
import { type Blend, mixColor, type PerHour, shineFrom, SUN } from './sky-cycle';

/** 外海盡頭的顏色；太陽那一側染上的顏色、多明顯 */
export interface SeaTone {
  far: Color;
  wash: Color;
  washed: number;
}

interface SeaLook {
  ramp: readonly (readonly [number, string, number])[];
  far: string;
  sky: string;
  foam: string;
  caustic: number;
  ripple: string;
  rippleAmount: number;
  glint: number;
  glade: number;
  selfLit: number;
  wash: readonly [color: string, amount: number];
}

/**
 * 海的顏色。ramp：[離海岸線多遠, 顏色, 不透明度]。淺的地方半透明，看得到水底的沙；
 * 最外圈淡出，接上海底那一大片。far：更遠的外海，越遠越深，海才有層次（俯看的島拿它當背景和霧；
 * 出海騎車拿它接天空在地平線以下那半）。
 * sky：斜看海面時映出來的天色；
 * caustic：淺水沙底晃動的光紋多亮；ripple：外海一小撇一小撇的波光；glade：晚上的月亮、貼著海的太陽在海面拖出來的那條光；
 * wash：夕陽、日出那一側的海染上多少天光（另一側還是原本的顏色）
 */
const SEA: PerHour<SeaLook> = {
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
    sky: '#d4efff',
    foam: '#ffffff',
    caustic: 0.9,
    ripple: '#e4f8ff',
    rippleAmount: 0.35,
    glint: 0.6,
    glade: 0,
    selfLit: 0,
    wash: ['#ff8a4a', 0],
  },
  dusk: {
    ramp: [
      [0.6, '#ffe9d2', 0.9],
      [1.3, '#f0cdb4', 0.55],
      [4, '#c79fb0', 0.8],
      [9, '#8d7fb4', 1],
      [13, '#7a74b0', 1],
      [17, '#7a74b0', 0],
    ],
    far: '#4d4f90',
    sky: '#ffb48a',
    foam: '#ffe9d8',
    caustic: 0.25,
    ripple: '#ffd09a',
    rippleAmount: 0.4,
    glint: 0.6,
    glade: 1,
    selfLit: 0.38,
    wash: ['#ff8a4a', 0.62],
  },
  night: {
    ramp: [
      [0.6, '#8aa3c0', 0.85],
      [1.3, '#33798f', 0.6],
      [4, '#2a6d8e', 0.85],
      [9, '#1f5580', 1],
      [13, '#1b4a76', 1],
      [17, '#1b4a76', 0],
    ],
    far: '#0d2a50',
    sky: '#4a63a0',
    // 晚上的泡沫是被月光照到的灰藍，不是白的：太亮會像自己在發光
    foam: '#7d92b4',
    caustic: 0,
    ripple: '#bcd6ff',
    rippleAmount: 0.12,
    glint: 0.5,
    glade: 1,
    selfLit: 0.95,
    wash: ['#ff8a4a', 0],
  },
  dawn: {
    ramp: [
      [0.6, '#fff4ec', 0.9],
      [1.3, '#c6ebe2', 0.55],
      [4, '#8fcfd8', 0.8],
      [9, '#68aad0', 1],
      [13, '#5a9ac6', 1],
      [17, '#5a9ac6', 0],
    ],
    far: '#427cb0',
    sky: '#ffd9d0',
    foam: '#fff4ec',
    caustic: 0.4,
    ripple: '#ffe9cc',
    rippleAmount: 0.4,
    glint: 0.6,
    glade: 0.8,
    selfLit: 0.32,
    wash: ['#ffb0b4', 0.45],
  },
};

/** 顏色表有幾格（每種天色一樣多） */
const RAMP_STOPS = SEA.day.ramp.length;

/**
 * 海面和海底那一大片共用的著色器函式（兩邊的細波紋、波光要一模一樣才接得起來）。
 *
 * - seaDetail：細波紋。六道不同方向、不同長短的小波疊起來，再用一層慢慢飄的雜訊把波峰扭彎，
 *   才不會看出規律。回傳海面的斜率（對 x、對 z）。每道波看「一個像素有幾公尺」決定要不要畫：
 *   比兩個像素還短的波就淡掉，遠處才不會閃成雜訊
 * - seaDash：外海一撇一撇的波光：把海面切成一格一格，每格放一撇扁扁的亮點，各自慢慢亮起、暗掉
 * - seaShine：從鏡頭看過去，海面把光源反射回來的地方最亮（法線一歪光就碎掉，變成一條閃爍的光帶）
 */
const SEA_GLSL = `
  uniform float uTime;
  uniform vec3 uLight;
  uniform vec3 uSkyTint;
  uniform vec3 uRipple;
  uniform float uRippleAmount;
  uniform float uGlade;
  uniform float uGlint;
  uniform float uHaze;
  uniform vec3 uSky;
  uniform float uSheen;
  uniform vec3 uWashColor;
  uniform float uWash;
  varying vec3 vWorld;

  float seaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float seaNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), u.x),
               mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  // 一道小波：方向 d、波長 len、高度 a，速度照深水波（長的跑得快）。回傳 a·k·cos，乘上方向就是斜率
  vec2 seaRipplet(vec2 p, vec2 d, float len, float a, float px, float warp) {
    float k = 6.2831 / len;
    float fade = 1.0 - smoothstep(0.25, 0.5, px / len);
    float ph = dot(p, d) * k - uTime * sqrt(9.8 * k) * 0.6 + warp;
    return d * (a * k * cos(ph) * fade);
  }
  // 一個像素有幾公尺（越遠越大）
  float seaPixel(vec2 p) { return length(fwidth(p)); }
  vec2 seaDetail(vec2 p) {
    vec2 w = p * 0.08 + vec2(uTime * 0.03, -uTime * 0.02);
    float warp = (seaNoise(w) - 0.5) * 6.0;
    float warp2 = (seaNoise(w * 2.3 + 11.0) - 0.5) * 6.0;
    float px = seaPixel(p);
    vec2 g = seaRipplet(p, vec2(0.96, 0.28), 5.3, 0.06, px, warp);
    g += seaRipplet(p, vec2(0.42, 0.91), 3.7, 0.04, px, warp2);
    g += seaRipplet(p, vec2(-0.71, 0.70), 2.3, 0.022, px, warp * 1.3);
    g += seaRipplet(p, vec2(0.85, -0.53), 1.6, 0.014, px, warp2 * 1.2);
    g += seaRipplet(p, vec2(-0.2, -0.98), 1.05, 0.008, px, warp * 0.7);
    g += seaRipplet(p, vec2(0.6, 0.8), 0.72, 0.005, px, warp2 * 0.8);
    return g;
  }

  // 太陽那一側的海染上天光，離岸越遠越明顯
  vec3 seaWash(vec3 col, vec2 p) {
    float side = dot(p, normalize(uLight.xz + 1e-4));
    return mix(col, uWashColor, uWash * smoothstep(-60.0, 170.0, side));
  }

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
  // 近處的波紋已經看得清楚、有自己的閃光，一撇一撇的波光只留給遠處（近看會變成一塊塊白斑）
  float seaRipple(vec2 p, float t) {
    float far = smoothstep(0.03, 0.12, seaPixel(p));
    return max(seaDash(p, t, 2.4), seaDash(p + 7.3, t * 1.2, 4.1) * 0.8) * far;
  }

  // 反射：view 是從鏡頭看出去的方向，n 是海面法線，sharp 越大光點越小
  float seaShine(vec3 view, vec3 n, vec3 light, float sharp) {
    return pow(max(dot(reflect(view, n), light), 0.0), sharp);
  }
  // 陽光、月光照在碎波上的閃光：一點一點的，比一個像素還小的閃光會糊成一片，所以遠處不畫
  float seaSparkle(vec3 view, vec3 n, vec3 light, vec2 p) {
    float near = 1.0 - smoothstep(0.03, 0.1, seaPixel(p));
    // 反光的那一片再切成一點一點，才是碎光；不然整塊白，看起來像泡沫
    float dots = smoothstep(0.6, 0.85, seaNoise(p * 9.0 + vec2(uTime * 0.7, -uTime * 0.5)));
    // 晚上只有月光那條路上會閃（月亮小，照不到別的地方）
    float path = mix(1.0, seaShine(view, vec3(0.0, 1.0, 0.0), light, 12.0), uGlade);
    return pow(max(dot(reflect(view, n), light), 0.0), 600.0) * near * dots * path;
  }
  // 斜看時映出天色：看得越斜越多（菲涅耳）
  float seaFresnel(vec3 view, vec3 n) {
    return 0.02 + 0.98 * pow(1.0 - max(dot(-view, n), 0.0), 5.0);
  }
  // 法線往光那邊歪的面亮一點、背光的暗一點：不管鏡頭在哪，都看得出一道道波紋
  float seaFacet(vec3 n, vec3 light) {
    return dot(normalize(n.xz + 1e-4), normalize(light.xz + 1e-4)) * length(n.xz);
  }
`;

/**
 * 遠方（片段著色器的最後一步，取代 three 的 fog_fragment）：
 * 斜斜看出去的海面映著天光，越貼近海平線越亮；霧最多只吃掉 uHaze 成，海才一直比天空深一階
 */
/**
 * 外海平面的顏色：遠近漸層、慢慢飄的明暗、碎波、反光和閃光。
 * 島的海底越深越換成這個顏色，兩邊才接得起來（要先有 SEA_GLSL）
 */
const FLOOR_GLSL = `
  uniform vec3 uNear;
  uniform vec3 uFar;
  uniform float uFrom;
  uniform float uTo;

  vec3 seaFloor(vec3 world) {
    vec2 p = world.xz;
    vec3 seaView = normalize(world - cameraPosition);
    float k = smoothstep(uFrom, uTo, length(p));
    // 大片大片、慢慢飄的明暗，外海才不會像一張色紙
    float swell = sin(p.x * 0.05 + uTime * 0.05) * sin(p.y * 0.07 - uTime * 0.04);
    vec2 slope = seaDetail(p);
    vec3 seaN = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 col = seaWash(mix(uNear, uFar, k), p) * (1.0 + swell * 0.06 + seaFacet(seaN, uLight));
    // 月光：從鏡頭看過去，海面反射剛好對到月亮的地方最亮，波光也在那裡特別多
    float glade = seaShine(seaView, vec3(0.0, 1.0, 0.0), uLight, 40.0) * uGlade;
    col += uRipple * glade * 0.12;
    float rip = seaRipple(p, uTime) * (uRippleAmount + glade * 2.0) * (1.0 - k * 0.6);
    col = mix(col, uRipple, min(rip, 1.0));
    col = mix(col, uSkyTint, seaFresnel(seaView, seaN) * 0.6);
    col += uRipple * seaSparkle(seaView, seaN, uLight, p) * uGlint * 3.0;
    return col;
  }
`;

const DISTANCE_GLSL = `
  // seaView 在 color_fragment 那段已經算好了（從鏡頭看出去的方向）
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
 * 浪（頂點著色器）：四道 Gerstner 波。跟一般的正弦波不同，水會往浪頭擠，浪頭尖、浪谷圓，
 * 浪頭會一前一後地推。離岸越遠浪越大。回傳的 crest 是「水擠得多緊」，外海拿來冒白頭浪
 */
const SWELL_GLSL = `
  uniform float uTime;
  attribute float aDist;
  varying float vDist;
  varying float vCrest;
  varying vec3 vSwellN;
  varying vec2 vXZ;
  varying vec3 vWorld;
  // 一道浪：方向 d、波數 k、速度 w、高度 a、尖度 q（0 是正弦，越大浪頭越尖）
  void swell(vec2 p, vec2 d, float k, float w, float a, float q, inout vec3 move, inout vec3 n) {
    d = normalize(d);
    float ph = dot(p, d) * k + uTime * w;
    float c = cos(ph);
    float s = sin(ph);
    move += vec3(d.x * q * a * c, a * s, d.y * q * a * c);
    n += vec3(-d.x * k * a * c, -q * k * a * s, -d.y * k * a * c);
  }
`;

/** 外海平面多大（正方形邊長）；飛在天上時再放大幾倍 */
const FLOOR_SIZE = 1200;
const WIDE = 6;

/**
 * 海：島附近一張細的網格，頂點跟著 Gerstner 浪起伏；更遠的地方交給海底那一大片、背景色和霧。
 * 海面的細波紋、天光、浪頭透光、淺水的光紋、碎浪和泡沫全在著色器裡算，不用任何貼圖。
 * 外海越遠越深，上面一撇一撇的波光；晚上多一條碎碎的月光。
 * 葉山的島和出海騎車的島共用
 */
export class Sea {
  /** 會動的海面 */
  readonly surface: Mesh<PlaneGeometry, MeshStandardMaterial>;
  /** 遠方：比地形最低處還低的一大片，才不會擋住淺水區底下的沙 */
  readonly floor: Mesh<PlaneGeometry, MeshBasicMaterial>;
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
  /** 外海平面（和島的海底）著色用的 uniform */
  private readonly floorUniforms: Record<string, { value: unknown }>;
  /** 霧最多吃掉遠方幾成（1 是全部吃掉） */
  private readonly haze = { value: 1 };
  /** 映在海平線附近的天光：顏色、多明顯（0 是沒有） */
  private readonly sky = { value: new Color() };
  private readonly sheen = { value: 0 };
  /** 太陽那一側的海染上的顏色、多明顯 */
  private readonly washColor = { value: new Color() };
  private readonly wash = { value: 0 };
  /** 斜看海面時映出的天色、淺水光紋多亮 */
  private readonly skyTint = { value: new Color() };
  private readonly caustic = { value: 0 };
  /** 顏色表：離岸多遠、那裡的顏色和不透明度 */
  private readonly rampD = { value: new Array<number>(RAMP_STOPS).fill(0) };
  private readonly rampC = { value: Array.from({ length: RAMP_STOPS }, () => new Vector4()) };
  /** 海面反射的那顆光（白天太陽、晚上月亮） */
  private readonly light = { value: SUN.clone() };

  /**
   * @param outline 海岸線
   * @param size 會動的海面有多大（正方形邊長，以原點為中心）
   * @param segments 每邊切幾格（約 0.4 一格浪才圓滑）
   * @param mouth 河口的水邊（沒有河的島不用給）
   */
  constructor(outline: XZ[], size: number, segments: number, mouth?: RiverMouth) {
    const shared = {
      uTime: this.time,
      uLight: this.light,
      uSkyTint: this.skyTint,
      uRipple: this.ripple,
      uRippleAmount: this.rippleAmount,
      uGlade: this.glade,
      uGlint: this.glint,
      uHaze: this.haze,
      uSky: this.sky,
      uSheen: this.sheen,
      uWashColor: this.washColor,
      uWash: this.wash,
    };

    const geo = new PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2);
    const pos = geo.attributes['position'];
    const dist = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      dist[i] = -signedDistance(pos.getX(i), pos.getZ(i), outline);
    }
    geo.setAttribute('aDist', new BufferAttribute(dist, 1));
    const material = new MeshStandardMaterial({
      transparent: true,
      // 霧一點：太亮滑的話，浪的斜面會把月亮反射成一條條梳子狀的光，而且只在近海這圈才有，
      // 到外海就被切掉。月光、陽光改由 seaShine 自己畫，近海和外海才接得起來
      roughness: 0.85,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, {
        uFoam: this.foam,
        uSelfLit: this.selfLit,
        uCaustic: this.caustic,
        uRampD: this.rampD,
        uRampC: this.rampC,
        ...mouthUniforms(mouth),
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${SWELL_GLSL}`)
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 move = vec3(0.0);
          vec3 swellN = vec3(0.0, 1.0, 0.0);
          // 淺水浪小、外海浪大；貼著岸的地方浪是平的：沙灘的坡很緩，水面一起一伏，
          // 水跟沙的交界就會前後亂跑，沿著沙灘的三角形切出一排鋸齒（潮水進退另外在著色器裡畫）
          float grow = mix(0.55, 1.5, smoothstep(0.5, 9.0, aDist)) * smoothstep(0.0, 2.0, aDist);
          swell(position.xz, vec2(1.0, 0.2), 0.55, 1.1, 0.075 * grow, 4.0, move, swellN);
          swell(position.xz, vec2(0.3, 1.0), 0.45, 0.8, 0.065 * grow, 4.0, move, swellN);
          swell(position.xz, vec2(-0.7, 0.7), 1.1, 1.7, 0.035 * grow, 3.0, move, swellN);
          swell(position.xz, vec2(0.8, -0.6), 1.7, 2.4, 0.018 * grow, 3.0, move, swellN);
          vec3 objectNormal = normalize(swellN);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed += move;
          vDist = aDist;
          vXZ = position.xz;
          vCrest = clamp((1.0 - swellN.y) * 1.6, 0.0, 1.0);
          vSwellN = objectNormal;
          vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uFoam;
          uniform float uSelfLit;
          uniform float uCaustic;
          uniform float uRampD[${RAMP_STOPS}];
          uniform vec4 uRampC[${RAMP_STOPS}];
          ${MOUTH_GLSL}
          varying float vDist;
          varying float vCrest;
          varying vec3 vSwellN;
          varying vec2 vXZ;
          ${SEA_GLSL}
          // 淺水沙底的光紋：兩層慢慢漂的網狀格紋（離最近兩個點一樣遠的地方最亮）疊起來
          float seaCell(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            float d1 = 8.0;
            float d2 = 8.0;
            for (int y = -1; y <= 1; y++) {
              for (int x = -1; x <= 1; x++) {
                vec2 o = vec2(float(x), float(y));
                vec2 h = vec2(seaHash(i + o), seaHash(i + o + 31.0));
                h = 0.5 + 0.4 * sin(uTime * 0.6 + 6.2831 * h);
                float d = length(o + h - f);
                if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
              }
            }
            return 1.0 - smoothstep(0.0, 0.12, d2 - d1);
          }
          // 照離岸多遠查顏色表（每一段線性內插）。在像素上查，不在頂點上查：
          // 岸邊幾十公分內顏色變得很快，頂點算好再內插會照著網格長出一排三角形鋸齒
          vec4 seaRamp(float d) {
            vec4 c = uRampC[0];
            for (int i = 1; i < ${RAMP_STOPS}; i++) {
              c = mix(c, uRampC[i], clamp((d - uRampD[i - 1]) / max(uRampD[i] - uRampD[i - 1], 1e-4), 0.0, 1.0));
            }
            return c;
          }
          // 離水邊多遠、在不在河口（浪花推不進河裡）、海水還剩幾成（往上游慢慢換成河水）。
          // 河口的沙灘往島裡凹，照直直的海岸線算的話，海面會切出一條橫線，凹進去的地方沒有水
          vec3 seaShore(float d, vec2 p) {
            vec2 m = mouthShore(p);
            if (m.y <= 0.0) return vec3(d, 0.0, 1.0);
            return vec3(mix(d, m.x, m.y), smoothstep(0.3, 1.2, m.x - d) * m.y, smoothstep(-8.0, 0.0, d));
          }
          // 泡沫的紋路：一團團的，不是一整片死白
          float seaLace(vec2 p) {
            float n = seaNoise(p * 2.2 + uTime * 0.15) * 0.6 + seaNoise(p * 5.3 - uTime * 0.1) * 0.4;
            return smoothstep(0.32, 0.62, n);
          }`,
        )
        .replace('#include <fog_fragment>', DISTANCE_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 shore = seaShore(vDist, vXZ);
          float dist = shore.x;
          diffuseColor *= seaRamp(dist);
          diffuseColor.rgb = seaWash(diffuseColor.rgb, vXZ);
          vec3 seaView = normalize(vWorld - cameraPosition);
          vec2 slope = seaDetail(vXZ);
          float shallow = 1.0 - smoothstep(0.8, 5.0, dist);
          // 浪的法線（世界座標，海面沒有轉）加上細波紋。淺水細波紋小一點，岸邊才不會毛毛的
          slope *= 1.0 - shallow * 0.6;
          vec3 seaN = normalize(vSwellN);
          seaN = normalize(vec3(seaN.x - slope.x * seaN.y, seaN.y, seaN.z - slope.y * seaN.y));

          // 朝著光的波面亮、背光的暗，看得出一道道波紋。
          // （試過讓浪頭透一點綠，但一條條斜斜的浪頭壓在淺水變深水的交界上，遠看是一整圈鋸齒）
          diffuseColor.rgb *= 1.0 + seaFacet(seaN, uLight);

          // 淺水沙底的光紋
          if (shallow > 0.0 && uCaustic > 0.0) {
            vec2 q = vXZ * 0.9 + slope * 3.0;
            float c = seaCell(q) * 0.6 + seaCell(q * 1.7 + 5.0) * 0.4;
            float cs = shallow * smoothstep(0.5, 1.4, dist) * uCaustic;
            // 先把淺水壓暗一點，亮紋才看得出來（不然淡淡的水色一加就白成一片）
            diffuseColor.rgb *= 1.0 - cs * 0.25;
            diffuseColor.rgb += c * cs * 0.45;
            diffuseColor.a = max(diffuseColor.a, c * cs * 0.8);
          }

          // 碎浪：一道道往岸上推，前緣利、後面拖著散開的泡沫，邊緣被雜訊打散
          float wob = (seaNoise(vXZ * 0.35 + uTime * 0.05) - 0.5) * 1.6;
          float u = fract((dist + wob) * 0.32 + uTime * 0.22);
          // 前緣和拖尾在 u 回到 0 之前都要淡完：不然接縫那條線沿著三角形的邊走，會變成一排鋸齒
          float band = (smoothstep(0.86, 0.9, u) + smoothstep(0.72, 0.88, u) * 0.12) * (1.0 - smoothstep(0.9, 0.98, u));
          float lace = seaLace(vXZ);
          float foam = band * lace * (1.0 - smoothstep(1.0, 3.5, dist));
          // 岸邊的白邊：跟著潮水一進一退，每一段的節奏不太一樣
          float tide = 0.55 + 0.4 * sin(uTime * 0.9 + vXZ.x * 0.25 + vXZ.y * 0.2) + wob * 0.15;
          float wash = 1.0 - smoothstep(tide - 0.3, tide, dist);
          float edge = 1.0 - smoothstep(tide - 0.08, tide, dist) - (1.0 - smoothstep(tide - 0.25, tide - 0.14, dist));
          foam = max(foam, wash * mix(0.55, 0.95, lace) + max(edge, 0.0) * 0.2);
          foam *= 1.0 - shore.y;
          // 外海偶爾冒的白頭浪：只在浪頭最擠的地方，一小撮一小撮
          foam = max(foam, smoothstep(0.8, 1.0, vCrest) * lace * lace * smoothstep(6.0, 10.0, dist) * 0.5);
          foam = min(foam, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, foam);

          // 離岸一段距離才開始有波光；月光那條路上特別多（跟外海同一套算法）
          float glade = seaShine(seaView, vec3(0.0, 1.0, 0.0), uLight, 40.0) * uGlade;
          float rip = seaRipple(vXZ, uTime) * smoothstep(3.0, 8.0, dist) * (uRippleAmount + glade * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRipple, min(rip, 1.0) * (1.0 - foam));
          diffuseColor.a = max(diffuseColor.a, foam);
          // 斜看映出天色（泡沫不映）
          float fres = seaFresnel(seaView, seaN) * (1.0 - foam);
          diffuseColor.rgb = mix(diffuseColor.rgb, uSkyTint, fres * 0.6);
          diffuseColor.a = max(diffuseColor.a, fres);
          // 到海岸線之前淡成透明，水跟沙交界那條線才看不出來
          diffuseColor.a *= smoothstep(-0.1, 0.35, dist) * shore.z;
          // 河的兩岸由河水貼著沙，海水離岸遠一點就淡掉，不然海面切到沙的鋸齒會從河水底下透出來
          diffuseColor.a *= mix(1.0, smoothstep(0.4, 2.0, dist), shore.y);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal = normalize((viewMatrix * vec4(seaN, 0.0)).xyz);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // 陽光、月光照在碎波上：一整片細細碎碎的閃光，離岸遠一點才有
          float sparkle = seaSparkle(seaView, seaN, uLight, vXZ) * smoothstep(2.0, 6.0, dist) * (1.0 - foam);
          totalEmissiveRadiance += uFoam * sparkle * uGlint * 3.0;
          // 晚上海水自己亮一點，泡沫不算（不然白浪像在發光）
          totalEmissiveRadiance += diffuseColor.rgb * uSelfLit * (1.0 - foam);
          totalEmissiveRadiance += uRipple * glade * 0.12;`,
        );
    };
    this.surface = new Mesh(geo, material);
    this.surface.receiveShadow = true;

    // 外海的漸層從海面淡出的地方開始，往外一路變深
    const shore = Math.max(...outline.map(([x, z]) => Math.hypot(x, z)));
    this.floorUniforms = {
      ...shared,
      uNear: this.near,
      uFar: this.far,
      uFrom: { value: shore + 12 },
      uTo: { value: shore + 12 + size },
    };
    const floorMaterial = new MeshBasicMaterial();
    floorMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.floorUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${SEA_GLSL}\n${FLOOR_GLSL}`)
        .replace('#include <fog_fragment>', DISTANCE_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 seaView = normalize(vWorld - cameraPosition); // 下面的遠方霧要用
          diffuseColor.rgb = seaFloor(vWorld);`,
        );
    };
    this.floor = new Mesh(
      new PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE).rotateX(-Math.PI / 2),
      floorMaterial,
    );
    this.floor.position.y = -3;
  }

  /**
   * 海底越深越看不到：地形在水面下的部分，越深越換成外海平面的樣子（同一套顏色、碎波、反光），
   * 深 2.2 公尺就完全一樣（島的海底平台在 -2.4，外海平面在 -3）。
   * 不然斜看時，視線穿過近岸半透明的水，會看到沙底接上外海平面的那條邊。
   * 接在地形材質原本的 onBeforeCompile 後面，不會蓋掉它
   */
  seabed(root: Object3D): void {
    // 匯出後名叫 terrain 的是外面一層空的群組，網格本身改了名，只有材質還叫 terrain
    let material: MeshStandardMaterial | null = null;
    root.traverse((o) => {
      if (
        o instanceof Mesh &&
        o.material instanceof MeshStandardMaterial &&
        o.material.name === 'terrain'
      ) {
        material = o.material;
      }
    });
    if (!material) return;
    const m: MeshStandardMaterial = material;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m, shader, renderer);
      // 時間換個名字，免得跟風的 uTime 撞名（兩邊各走各的鐘）
      const glsl = `${SEA_GLSL}\n${FLOOR_GLSL}`.replace(/\buTime\b/g, 'uSeaTime');
      const { uTime, ...rest } = this.floorUniforms;
      Object.assign(shader.uniforms, rest, { uSeaTime: uTime });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${glsl}`)
        .replace(
          '#include <tonemapping_fragment>',
          `gl_FragColor.rgb = mix(gl_FragColor.rgb, seaFloor(vWorld), 1.0 - smoothstep(-2.2, -0.4, vWorld.y));
          #include <tonemapping_fragment>`,
        );
    };
    m.needsUpdate = true;
  }

  /**
   * 遠方的樣子（出海騎車平平看出去才需要；葉山的島是俯看，維持預設）。
   * @param haze 霧最多吃掉遠方幾成
   * @param sky 映在海平線附近的天光顏色
   * @param sheen 天光多明顯（0 是沒有）
   */
  setDistance(haze: number, sky: Color, sheen: number): void {
    this.haze.value = haze;
    this.sky.value.copy(sky);
    this.sheen.value = sheen;
  }

  /** 飛在天上看得遠：外海平面拉大，邊緣才不會露在海平線前面。回傳鏡頭要看得到多遠 */
  widen(on: boolean): number {
    const k = on ? WIDE : 1;
    this.floor.scale.set(k, 1, k);
    return (FLOOR_SIZE / 2) * k * Math.SQRT2;
  }

  update(t: number): void {
    this.time.value = t;
  }

  /** 照天色重新上色。回傳外海最遠處的顏色，場景拿去當背景和霧 */
  paint(m: Blend): SeaTone {
    const [a, b] = [SEA[m.a], SEA[m.b]];
    const mix = (of: (look: SeaLook) => number) => of(a) + (of(b) - of(a)) * m.k;
    const c = new Color();
    a.ramp.forEach(([d, hex, alpha], i) => {
      const [toD, toHex, toAlpha] = b.ramp[i];
      this.rampD.value[i] = d + (toD - d) * m.k;
      mixColor(c, m, hex, toHex);
      this.rampC.value[i].set(c.r, c.g, c.b, alpha + (toAlpha - alpha) * m.k);
    });

    const { dir, dim } = shineFrom(m);
    this.light.value.copy(dir);
    mixColor(this.foam.value, m, a.foam, b.foam);
    this.glint.value = mix((l) => l.glint) * dim;
    mixColor(this.ripple.value, m, a.ripple, b.ripple);
    this.rippleAmount.value = mix((l) => l.rippleAmount);
    this.glade.value = mix((l) => l.glade) * dim;
    this.selfLit.value = mix((l) => l.selfLit);
    mixColor(this.skyTint.value, m, a.sky, b.sky);
    // 太陽換月亮時方向會跳，跟著 dim 先淡掉
    this.wash.value = mix((l) => l.wash[1]) * dim;
    mixColor(this.washColor.value, m, a.wash[0], b.wash[0]);
    this.caustic.value = mix((l) => l.caustic);
    const last = RAMP_STOPS - 1;
    mixColor(this.near.value, m, a.ramp[last][1], b.ramp[last][1]);
    mixColor(this.far.value, m, a.far, b.far);
    return {
      far: this.far.value.clone(),
      wash: this.washColor.value.clone(),
      washed: this.wash.value,
    };
  }
}
