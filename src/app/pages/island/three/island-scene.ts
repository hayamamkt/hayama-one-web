import {
  ACESFilmicToneMapping,
  BufferAttribute,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BUILDINGS, type BuildingId } from '../../../core/site/island';
import { fitHeight, loadMob } from './mob-loader';
import { Neon } from './neon';
import { Slime } from './slime';
import { Wind } from './wind';

/**
 * 首頁的 3D 島。模型由 tools/blender/build_island.py 在 Blender 裡生成：
 * - /models/island.glb   地形、建築、植物（平滑的一般 3D，帶法線，meshopt 壓縮）
 * - /models/island.json  海岸線、小路、建築與路燈位置（海的顏色與小地圖都靠它）
 *
 * 這裡只負責：打光、海、鏡頭、點選、夜晚、讓小東西動起來。純 Three.js，不依賴 Angular。
 */

type XZ = [number, number];

export interface IslandData {
  outline: XZ[];
  terrace: XZ[];
  paths: XZ[][];
  plaza: { x: number; z: number; r: number };
  buildings: Record<BuildingId, { x: number; z: number; y: number; r: number }>;
  anchors: Record<BuildingId, [number, number, number]>;
  lamps: [number, number, number][];
  /** 碼頭末端 */
  dock: XZ;
  /** 史萊姆散步的路線（閉合曲線上的點） */
  slimeWalk: XZ[];
  /** 稻草人站的位置 [x, y, z] */
  scarecrow: [number, number, number];
  /** 電玩館大招牌打在地上的燈 [x, y, z] */
  neonLight: [number, number, number];
}

/** 標籤位置：相對畫面的百分比 */
export type Anchors = Record<BuildingId, { x: number; y: number }>;

/** 鏡頭看著哪裡、朝哪個方向（給小地圖） */
export interface View {
  x: number;
  z: number;
  /** 視線方向在 xz 平面上的角度：atan2(dx, dz) */
  heading: number;
}

/** 場景往外通知的事；換頁回來重新接上時可以換一組 */
export interface IslandSceneHandlers {
  onPick: (id: BuildingId) => void;
  onAnchors: (anchors: Anchors) => void;
  onView: (view: View) => void;
}

export interface IslandSceneOptions extends IslandSceneHandlers {
  reducedMotion: boolean;
}

const MODEL_URL = '/models/island';
const FOV = 30;
const HOME = new Vector3(0, 1.4, 0.4);
const PAN_LIMIT = 13;
const SCARECROW_HEIGHT = 2.4;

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

const LIGHT = {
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
  [/^robot_eye/, null, 0.6, 1.6],
  [/^dice$/, null, 0.15, 0.9],
  [/^sign_yellow$/, null, 0, 0.35],
];

interface Glow {
  material: MeshStandardMaterial;
  day: number;
  night: number;
  base: Color;
  nightColor: Color | null;
}

interface Orbit {
  r: number;
  y: number;
  speed: number;
  phase: number;
  /** 左右翅膀（原點在肩膀） */
  wings: Object3D[];
}

export class IslandScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 400);
  private readonly controls: OrbitControls;
  private readonly timer = new Timer();
  private readonly raycaster = new Raycaster();

  private readonly hemi = new HemisphereLight();
  private readonly sun = new DirectionalLight();
  private readonly lampLights: PointLight[] = [];
  private readonly glows: Glow[] = [];
  private readonly seaTime = { value: 0 };
  /** 浪花的顏色（晚上暗一點） */
  private readonly seaFoam = { value: new Color('#ffffff') };
  /** 海面閃光的強度（晚上是月光，弱一點） */
  private readonly seaGlint = { value: 0.8 };
  private sea: Mesh | null = null;
  private seaFloor: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private seaDist: Float32Array | null = null;
  private ring: Mesh | null = null;

  private data: IslandData | null = null;
  private pickables: Object3D[] = [];
  private readonly mobs: {
    dice?: Object3D;
    boat?: Object3D;
    walker?: Object3D;
    gulls: Object3D[];
  } = { gulls: [] };
  private walkerBase: { y: number; ry: number } | null = null;
  private readonly neon = new Neon();
  private boatY = 0;
  private slime: Slime | null = null;
  private readonly wind = new Wind();

  private night = false;
  private selected: BuildingId | null = null;
  private flight: { from: Vector3; to: Vector3; t: number } | null = null;
  private dirty = true;
  private lastView = '';
  private disposed = false;
  private pointerDown: Vector2 | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private opts: IslandSceneOptions,
  ) {
    // WebGL 建不起來會在這裡丟例外，外殼接到就改用插畫版
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.sun.position.set(-16, 30, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    Object.assign(this.sun.shadow.camera, {
      left: -22,
      right: 22,
      top: 22,
      bottom: -22,
      near: 5,
      far: 80,
    });
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      minPolarAngle: 0.45,
      maxPolarAngle: 1.08,
      screenSpacePanning: false,
      rotateSpeed: 0.6,
      zoomSpeed: 0.8,
    });
    this.controls.target.copy(HOME);
    this.camera.position.set(0, 30, 40).add(HOME);
    this.controls.addEventListener('change', () => this.clampTarget());
    this.controls.addEventListener('start', () => (this.flight = null));

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);
  }

  /** 載入模型與資料。完成前什麼都不畫，外殼會繼續顯示插畫版 */
  async load(): Promise<IslandData> {
    const dataPromise = fetch(`${MODEL_URL}.json`).then((r) => {
      if (!r.ok) throw new Error(`island.json ${r.status}`);
      return r.json() as Promise<IslandData>;
    });
    // 島民載入失敗不影響島本身
    const optional = <T>(what: string, p: Promise<T>) =>
      p.catch((err: unknown) => (console.warn(`${what}沒來`, err), null));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // 模型用 gltfpack 壓縮過
    const [gltf, data, slime, scarecrow] = await Promise.all([
      loader.loadAsync(`${MODEL_URL}.glb`),
      dataPromise,
      optional(
        '史萊姆',
        dataPromise.then((d) => Slime.load(d.slimeWalk)),
      ),
      optional('稻草人', loadMob('scarecrow')),
    ]);
    if (this.disposed) return data;
    this.data = data;

    const root = gltf.scene;
    const ids = new Set<string>(BUILDINGS.map((b) => b.id));
    const converted = new Map<Material, MeshStandardMaterial>();
    root.traverse((obj) => {
      const id = /^bld_([a-z]+)/.exec(obj.name)?.[1];
      if (id && ids.has(id)) obj.userData['building'] = id;
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = obj.name !== 'terrain';
      obj.receiveShadow = true;
      obj.material = this.convertMaterial(
        obj.material,
        !!obj.geometry.attributes['color'],
        converted,
      );
    });
    this.scene.add(root);
    this.pickables = [];
    root.traverse((obj) => {
      if (obj instanceof Mesh && this.buildingOf(obj)) this.pickables.push(obj);
    });

    this.mobs.dice = root.getObjectByName('bld_sigiroll_dice');
    this.slime = slime;
    if (slime) this.scene.add(slime.root);
    if (scarecrow) {
      // 大約一個半史萊姆高、比房子矮一截
      fitHeight(scarecrow, SCARECROW_HEIGHT);
      scarecrow.position.set(...data.scarecrow);
      this.scene.add(scarecrow);
      this.wind.addStiff(scarecrow);
    }
    root.traverse((obj) => {
      if (/^sunflower_\d+$/.test(obj.name)) this.wind.addSunflower(obj);
    });
    const bigTree = root.getObjectByName('bigtree');
    if (bigTree) this.wind.addTree(bigTree);
    this.mobs.boat = root.getObjectByName('mob_boat');
    this.boatY = this.mobs.boat?.position.y ?? 0;
    const gull = root.getObjectByName('mob_gull');
    if (gull) {
      this.mobs.gulls = [gull, gull.clone(), gull.clone()];
      this.mobs.gulls.forEach((g, i) => {
        g.userData['orbit'] = {
          r: 9 + i * 3.5,
          y: 9 + i * 0.8,
          speed: 0.22 - i * 0.04,
          phase: i * 2.1,
          wings: ['l', 'r'].map((s) => g.getObjectByName(`mob_gull_wing_${s}`)).filter((w) => !!w),
        } satisfies Orbit;
        this.scene.add(g);
      });
    }

    for (const [x, y, z] of data.lamps) {
      const light = new PointLight('#ffc76e', 0, 7.5, 2);
      light.position.set(x, y - 0.2, z);
      this.lampLights.push(light);
      this.scene.add(light);
    }
    const neonLight = new PointLight('#ff3fa4', 0, 10, 2);
    neonLight.position.set(...data.neonLight);
    this.neon.addLight(neonLight, 'ff3fa4', 16);
    this.scene.add(neonLight);

    const walker = root.getObjectByName('bld_breakout_walker');
    if (walker) {
      this.mobs.walker = walker;
      this.walkerBase = { y: walker.position.y, ry: walker.rotation.y };
    }

    this.buildSea(data);
    this.buildRing();
    this.applyMood();
    if (this.selected) this.placeRing(this.selected);
    this.resize();
    this.timer.connect(document);
    this.renderer.setAnimationLoop(this.tick);
    return data;
  }

  /** 換頁離開首頁：停下來但不拆掉，回來時接回去就好，不用重新載入 */
  pause(): void {
    this.renderer.setAnimationLoop(null);
  }

  /** 回到首頁：換上新的一組通知對象，重新開始畫，並馬上送出標籤位置 */
  resume(handlers: IslandSceneHandlers): void {
    this.opts = { ...this.opts, ...handlers };
    this.lastView = '';
    this.dirty = true;
    this.resize();
    this.emitView();
    if (this.data) this.renderer.setAnimationLoop(this.tick);
  }

  setNight(night: boolean): void {
    this.night = night;
    this.applyMood();
  }

  /** 選了某棟：圈起來，鏡頭把它移到畫面正中間（第一次不飛，保持全景） */
  setSelected(id: BuildingId): void {
    if (id === this.selected) return;
    const first = this.selected === null;
    this.selected = id;
    if (!this.data) return;
    this.placeRing(id);
    if (first) return;
    const b = this.data.buildings[id];
    // 看著建築的半腰（地面和標籤的中間），整棟才會在正中間
    const to = new Vector3(b.x, (b.y + this.data.anchors[id][1]) / 2, b.z);
    if (this.opts.reducedMotion) {
      this.moveTarget(to.sub(this.controls.target));
    } else {
      this.flight = { from: this.controls.target.clone(), to, t: 0 };
    }
    this.dirty = true;
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const aspect = w / h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = aspect;
    // 橫向能看到整座島；直向寬度不夠，退後一些、允許左右裁切
    const fit = 13.5 / (Math.tan((FOV * Math.PI) / 360) * aspect);
    const distance = Math.min(80, Math.max(58, fit));
    // 直向時上面有標題和按鈕、下面有卡片：把畫面往下挪一點，塔頂的標籤才不會被蓋住
    if (aspect < 1) this.camera.setViewOffset(w, h, 0, -h * 0.07, w, h);
    else this.camera.clearViewOffset();
    this.controls.minDistance = 20;
    this.controls.maxDistance = distance * 1.25;
    const offset = this.camera.position.clone().sub(this.controls.target).setLength(distance);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.dirty = true;
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.controls.dispose();
    const materials = new Set<Material>();
    this.scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.geometry.dispose();
      (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) =>
        materials.add(m),
      );
    });
    materials.forEach((m) => m.dispose());
    this.timer.dispose();
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------- 每一格

  private readonly tick = (time: number): void => {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const animate = !this.opts.reducedMotion;

    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / 0.9);
      const k = f.t < 0.5 ? 2 * f.t ** 2 : 1 - (-2 * f.t + 2) ** 2 / 2; // easeInOutQuad
      this.moveTarget(f.from.clone().lerp(f.to, k).sub(this.controls.target));
      if (f.t === 1) this.flight = null;
    }
    const moved = this.controls.update();

    const t = this.timer.getElapsed();
    if (animate) this.animate(t, dt);
    if (this.slime?.update(t, animate)) this.dirty = true;
    if (animate || moved || this.dirty) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
      this.emitView();
    }
  };

  private animate(t: number, dt: number): void {
    this.seaTime.value = t;
    this.wind.update(t);
    this.neon.update(t);
    const { dice, boat, walker, gulls } = this.mobs;
    if (walker && this.walkerBase) {
      // 機器人在充電：像呼吸一樣上下、慢慢左右張望
      walker.position.y = this.walkerBase.y + Math.sin(t * 2.1) * 0.025;
      walker.rotation.y = this.walkerBase.ry + Math.sin(t * 0.35) * 0.4 + Math.sin(t * 1.1) * 0.05;
      walker.rotation.x = Math.sin(t * 2.1 + 0.6) * 0.02;
    }
    if (dice && this.data) {
      dice.rotation.y += dt * 0.7;
      dice.rotation.x = Math.sin(t * 0.6) * 0.3;
      dice.position.y = this.data.buildings.sigiroll.y + 9 + Math.sin(t * 1.4) * 0.25;
    }
    if (boat) {
      boat.position.y = this.boatY + Math.sin(t * 1.3) * 0.08;
      boat.rotation.z = Math.sin(t * 0.9) * 0.04;
    }
    for (const g of gulls) {
      const o = g.userData['orbit'] as Orbit;
      const a = t * o.speed + o.phase;
      // 拍幾下、滑翔一陣：翅膀繞著肩膀上下拍，身體跟著微微起伏
      const glide = Math.max(0, Math.sin(t * 0.5 + o.phase));
      const flap = Math.sin(t * 7 + o.phase) * (1 - glide);
      g.position.set(
        Math.cos(a) * o.r,
        o.y + Math.sin(t * 0.8 + o.phase) * 0.6 - flap * 0.05,
        Math.sin(a) * o.r * 0.8,
      );
      g.rotation.y = Math.atan2(Math.sin(a), -0.8 * Math.cos(a));
      g.rotation.z = -0.25; // 繞圈時往內側傾
      o.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.12 + flap * 0.6)));
    }
    if (this.ring) {
      const s = 1 + Math.sin(t * 3) * 0.04;
      this.ring.scale.set(s, 1, s);
    }
  }

  // ---------------------------------------------------------------- 建立

  /**
   * glTF 給的 PBR 材質重建一份乾淨的：保留顏色與粗糙度、不要金屬感；
   * 自發光交給 applyMood 依白天晚上調整（見 GLOW）
   */
  private convertMaterial(
    src: Material | Material[],
    vertexColors: boolean,
    cache: Map<Material, MeshStandardMaterial>,
  ): MeshStandardMaterial {
    const s = (Array.isArray(src) ? src[0] : src) as MeshStandardMaterial;
    const hit = cache.get(s);
    if (hit) return hit;
    const m = new MeshStandardMaterial({
      color: s.color,
      vertexColors,
      roughness: s.roughness,
      metalness: 0,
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
    cache.set(s, m);
    return m;
  }

  /**
   * 海：島附近一張細的網格，頂點跟著時間起伏；更遠的地方交給背景色和霧。
   * 四道不同方向、不同長短的浪疊在一起，離岸越遠浪越大；靠岸的地方有一條條白浪往沙灘推，
   * 岸邊的白邊跟著潮水一進一退
   */
  private buildSea(data: IslandData): void {
    const geo = new PlaneGeometry(70, 70, 175, 175).rotateX(-Math.PI / 2);
    const pos = geo.attributes['position'];
    this.seaDist = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.seaDist[i] = -signedDistance(pos.getX(i), pos.getZ(i), data.outline);
    }
    geo.setAttribute('color', new BufferAttribute(new Float32Array(pos.count * 4), 4));
    geo.setAttribute('aDist', new BufferAttribute(this.seaDist, 1));
    const material = new MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      roughness: 0.3,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uTime'] = this.seaTime;
      shader.uniforms['uFoam'] = this.seaFoam;
      shader.uniforms['uGlint'] = this.seaGlint;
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
    this.sea = new Mesh(geo, material);
    this.sea.receiveShadow = true;
    this.scene.add(this.sea);

    // 比地形最低處還低，才不會擋住淺水區底下的沙
    this.seaFloor = new Mesh(
      new PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
      new MeshBasicMaterial(),
    );
    this.seaFloor.position.y = -3;
    this.scene.add(this.seaFloor);
  }

  private paintSea(): void {
    if (!this.sea || !this.seaDist || !this.seaFloor) return;
    const ramp = SEA_RAMP[this.night ? 'night' : 'day'].map(
      ([d, c, a]) => [d, new Color(c), a] as const,
    );
    const colors = this.sea.geometry.attributes['color'] as BufferAttribute;
    const c = new Color();
    for (let i = 0; i < this.seaDist.length; i++) {
      const d = this.seaDist[i];
      let k = ramp.findIndex(([rd]) => rd >= d);
      if (k === -1) k = ramp.length - 1;
      const [d1, c1, a1] = ramp[Math.max(0, k - 1)];
      const [d2, c2, a2] = ramp[k];
      const f = d2 === d1 ? 1 : Math.min(1, Math.max(0, (d - d1) / (d2 - d1)));
      c.copy(c1).lerp(c2, f);
      colors.setXYZW(i, c.r, c.g, c.b, a1 + (a2 - a1) * f);
    }
    colors.needsUpdate = true;

    this.seaFoam.value.set(this.night ? '#a9c4e4' : '#ffffff');
    this.seaGlint.value = this.night ? 0.35 : 0.8;
    const deep = ramp[ramp.length - 1][1];
    this.scene.background = deep.clone();
    this.scene.fog = new Fog(deep.clone(), 90, 200);
    this.seaFloor.material.color.copy(deep);
  }

  private buildRing(): void {
    this.ring = new Mesh(
      new RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        color: '#7b4dff',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.ring.renderOrder = 2;
    this.scene.add(this.ring);
  }

  private placeRing(id: BuildingId): void {
    const b = this.data?.buildings[id];
    if (!b || !this.ring) return;
    this.ring.position.set(b.x, b.y + 0.14, b.z);
    this.ring.geometry.dispose();
    this.ring.geometry = new RingGeometry(b.r - 0.28, b.r, 48).rotateX(-Math.PI / 2);
    this.dirty = true;
  }

  private applyMood(): void {
    const l = LIGHT[this.night ? 'night' : 'day'];
    this.hemi.color.set(l.sky);
    this.hemi.groundColor.set(l.ground);
    this.hemi.intensity = l.hemi;
    this.sun.color.set(l.sun);
    this.sun.intensity = l.sunI;
    this.lampLights.forEach((p) => (p.intensity = l.lamp));
    for (const g of this.glows) {
      g.material.emissive.copy(this.night && g.nightColor ? g.nightColor : g.base);
      g.material.emissiveIntensity = this.night ? g.night : g.day;
    }
    this.neon.setNight(this.night);
    this.paintSea();
    this.dirty = true;
  }

  // ---------------------------------------------------------------- 鏡頭

  private moveTarget(delta: Vector3): void {
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  /** 拖曳平移不要跑出島外太遠 */
  private clampTarget(): void {
    const t = this.controls.target;
    const len = Math.hypot(t.x, t.z);
    if (len > PAN_LIMIT) {
      const k = PAN_LIMIT / len - 1;
      this.moveTarget(new Vector3(t.x * k, 0, t.z * k));
    }
  }

  /** 鏡頭動了才重新投影標籤位置，避免每一格都叫 Angular 更新 */
  private emitView(): void {
    if (!this.data) return;
    const p = this.camera.position;
    const key = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)},${this.canvas.clientWidth}x${this.canvas.clientHeight}`;
    if (key === this.lastView) return;
    this.lastView = key;

    const anchors = {} as Anchors;
    const v = new Vector3();
    for (const [id, [x, y, z]] of Object.entries(this.data.anchors) as [BuildingId, number[]][]) {
      v.set(x, y, z).project(this.camera);
      anchors[id] = { x: ((v.x + 1) / 2) * 100, y: ((1 - v.y) / 2) * 100 };
    }
    this.opts.onAnchors(anchors);
    const t = this.controls.target;
    this.opts.onView({ x: t.x, z: t.z, heading: Math.atan2(t.x - p.x, t.z - p.z) });
  }

  // ---------------------------------------------------------------- 點選

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointerDown = new Vector2(e.clientX, e.clientY);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const start = this.pointerDown;
    this.pointerDown = null;
    if (!start || start.distanceTo(new Vector2(e.clientX, e.clientY)) > 6) return; // 是拖曳，不是點
    const hit = this.hit(e);
    if (hit === 'slime') this.slime?.poke(this.timer.getElapsed());
    else if (hit) this.opts.onPick(hit);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.buttons || e.pointerType !== 'mouse') return;
    this.canvas.style.cursor = this.hit(e) ? 'pointer' : '';
  };

  /** 滑鼠底下是哪棟建築，或是史萊姆 */
  private hit(e: PointerEvent): BuildingId | 'slime' | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = this.slime ? [...this.pickables, this.slime.root] : this.pickables;
    const [first] = this.raycaster.intersectObjects(targets, true);
    if (!first) return null;
    return this.slime?.owns(first.object) ? 'slime' : this.buildingOf(first.object);
  }

  private buildingOf(obj: Object3D | null): BuildingId | null {
    for (let o = obj; o; o = o.parent) {
      if (o.userData['building']) return o.userData['building'] as BuildingId;
    }
    return null;
  }
}

// ---------------------------------------------------------------- 幾何小工具

function segmentDistance(px: number, pz: number, [ax, az]: XZ, [bx, bz]: XZ): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

/** 點到多邊形的距離：裡面為正、外面為負（跟 Blender 腳本的 signed_dist 一樣） */
export function signedDistance(x: number, z: number, poly: XZ[]): number {
  let d = Infinity;
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    d = Math.min(d, segmentDistance(x, z, a, b));
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside ? d : -d;
}
