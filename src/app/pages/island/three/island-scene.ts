import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  OctahedronGeometry,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Raycaster,
  Scene,
  Shape,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { BuildingId } from '../../../core/site/island';

/**
 * 首頁的低多邊形 3D 島。純 Three.js，不依賴 Angular，方便單獨調整。
 *
 * 座標沿用 tools/art/hub.py 的格子座標 (i, j)：世界座標 x = i、z = j，再減掉島中心。
 * 高度：插畫裡的像素高度 ÷ PX，換成世界單位。
 */
const CENTER = { i: 6.5, j: 6 };
const PX = 32;

export type Anchors = Record<BuildingId, { x: number; y: number }>;

export interface IslandSceneOptions {
  reducedMotion: boolean;
  onPick: (id: BuildingId) => void;
  onAnchors: (anchors: Anchors) => void;
}

const PALETTE = {
  day: {
    sea: '#2F8DB0',
    seaDeep: '#2a7fa0',
    grass: '#84BF76',
    sky: '#9fd7ec',
    window: '#BFE3F2',
    windowGlow: 0,
    hemi: 2.4,
    sun: 2.6,
    sunColor: '#fff4e0',
  },
  night: {
    sea: '#17304D',
    seaDeep: '#122840',
    grass: '#4E7A55',
    sky: '#0f1c33',
    window: '#FFE27A',
    windowGlow: 1.6,
    hemi: 0.9,
    sun: 0.9,
    sunColor: '#9db8ff',
  },
};

/** 標籤要掛在哪裡（格子座標 + 像素高度），跟 2D 版的 spots 一致 */
const LABEL_SPOTS: Record<BuildingId, [number, number, number]> = {
  breakout: [3.3, 3.6, 90],
  sigiroll: [9.7, 2.9, 190],
  ninmei: [9.9, 8, 80],
  blog: [3.5, 9, 72],
  lot: [7.1, 2.4, 70],
  news: [7.9, 10.8, 70],
};

const TREES: [number, number][] = [
  [1.5, 6],
  [1.8, 7.2],
  [4.8, 2],
  [5.2, 11],
  [11.6, 5],
  [12, 6.2],
  [8.2, 1.2],
  [11.5, 10.4],
  [4.6, 6.8],
  [8.6, 5.2],
  [1.6, 4.6],
  [12.2, 8.2],
];

const wx = (i: number) => i - CENTER.i;
const wz = (j: number) => j - CENTER.j;
const mat = (color: string) => new MeshLambertMaterial({ color, flatShading: true });

/** 隨機數固定種子，每次產生的島長得一樣 */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export class IslandScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly controls: OrbitControls;
  private readonly raycaster = new Raycaster();
  private readonly buildings = new Map<BuildingId, Group>();
  private readonly baseY = new Map<BuildingId, number>();

  private readonly hemi = new HemisphereLight('#ffffff', '#5a6b4a', PALETTE.day.hemi);
  private readonly sun = new DirectionalLight(PALETTE.day.sunColor, PALETTE.day.sun);
  private readonly seaMat = mat(PALETTE.day.sea);
  private readonly grassMat = mat(PALETTE.day.grass);
  private readonly windowMat = new MeshLambertMaterial({
    color: PALETTE.day.window,
    emissive: PALETTE.day.window,
    emissiveIntensity: 0,
  });

  private sea!: Mesh;
  private seaBase!: Float32Array;
  private dice!: Mesh;
  private selected: BuildingId | null = null;
  private night = 0;
  private nightTarget = 0;
  private frame = 0;
  private clockStart = performance.now();
  private readonly downAt = new Vector2();
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: IslandSceneOptions,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.scene.background = new Color(PALETTE.day.sky);
    this.buildLights();
    this.buildSea();
    this.buildIsland();
    this.buildBuildings();

    // 等角視角：仰角 30°，從 +x +z 方向看過來（跟 2D 插畫一樣）
    this.camera.position.set(20, 20 * Math.SQRT2 * Math.tan(Math.PI / 6), 20);
    this.camera.near = 0.1;
    this.camera.far = 200;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.5, 0);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minZoom = 0.8;
    this.controls.maxZoom = 2.2;
    this.controls.minPolarAngle = 0.75;
    this.controls.maxPolarAngle = 1.2;
    this.controls.minAzimuthAngle = Math.PI / 4 - 0.7;
    this.controls.maxAzimuthAngle = Math.PI / 4 + 0.7;
    this.controls.addEventListener('change', () => this.emitAnchors());

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);

    this.resize();
    this.loop();
  }

  setNight(night: boolean): void {
    this.nightTarget = night ? 1 : 0;
  }

  setSelected(id: BuildingId): void {
    this.selected = id;
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    // 寬螢幕以高度為準，直向手機以寬度為準，讓整座島都放得下
    const halfH = Math.max(7.4, 8.8 / aspect);
    this.camera.left = -halfH * aspect;
    this.camera.right = halfH * aspect;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    // 直向時把島往上推，留位置給下方的卡片
    if (aspect < 1) this.camera.setViewOffset(w, h, 0, h * 0.12, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.emitAnchors();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.scene.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.geometry.dispose();
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        materials.forEach((m) => {
          (m as MeshLambertMaterial).map?.dispose();
          m.dispose();
        });
      }
    });
    this.renderer.dispose();
  }

  // ---------- 每一格畫面 ----------

  private loop = () => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    const t = (performance.now() - this.clockStart) / 1000;
    this.controls.update();
    this.updateNight();
    if (!this.opts.reducedMotion) this.animate(t);
    this.renderer.render(this.scene, this.camera);
  };

  private animate(t: number): void {
    // 海面起伏：只動頂點高度，法線交給 flatShading 在著色器裡算
    const pos = this.sea.geometry.attributes['position'] as BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const x = this.seaBase[k * 3];
      const y = this.seaBase[k * 3 + 1];
      pos.setZ(
        k,
        this.seaBase[k * 3 + 2] +
          Math.sin(t * 0.9 + x * 0.35) * 0.12 +
          Math.cos(t * 0.7 + y * 0.4) * 0.1,
      );
    }
    pos.needsUpdate = true;

    this.dice.rotation.y = t * 0.8;
    this.dice.rotation.x = Math.sin(t * 0.6) * 0.4;
    this.dice.position.y = this.dice.userData['baseY'] + Math.sin(t * 1.6) * 0.12;

    for (const [id, group] of this.buildings) {
      const lift = id === this.selected ? 0.1 + Math.abs(Math.sin(t * 3)) * 0.14 : 0;
      group.position.y += ((this.baseY.get(id) ?? 0) + lift - group.position.y) * 0.2;
    }
  }

  private updateNight(): void {
    if (Math.abs(this.night - this.nightTarget) < 0.001) return;
    this.night += (this.nightTarget - this.night) * 0.08;
    const k = this.night;
    const mix = (a: string, b: string) => new Color(a).lerp(new Color(b), k);
    this.seaMat.color = mix(PALETTE.day.sea, PALETTE.night.sea);
    this.grassMat.color = mix(PALETTE.day.grass, PALETTE.night.grass);
    (this.scene.background as Color).copy(mix(PALETTE.day.sky, PALETTE.night.sky));
    this.windowMat.color = mix(PALETTE.day.window, PALETTE.night.window);
    this.windowMat.emissive = this.windowMat.color;
    this.windowMat.emissiveIntensity = PALETTE.night.windowGlow * k;
    this.hemi.intensity = PALETTE.day.hemi + (PALETTE.night.hemi - PALETTE.day.hemi) * k;
    this.sun.intensity = PALETTE.day.sun + (PALETTE.night.sun - PALETTE.day.sun) * k;
    this.sun.color = mix(PALETTE.day.sunColor, PALETTE.night.sunColor);
  }

  // ---------- 點選 ----------

  private onPointerDown = (e: PointerEvent) => this.downAt.set(e.clientX, e.clientY);

  private onPointerUp = (e: PointerEvent) => {
    // 拖曳旋轉不算點擊
    if (this.downAt.distanceTo(new Vector2(e.clientX, e.clientY)) > 6) return;
    const id = this.hit(e);
    if (id) this.opts.onPick(id);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.buttons) return;
    this.canvas.style.cursor = this.hit(e) ? 'pointer' : 'grab';
  };

  private hit(e: PointerEvent): BuildingId | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([...this.buildings.values()], true);
    let obj: Object3D | null = hits[0]?.object ?? null;
    while (obj && !obj.userData['building']) obj = obj.parent;
    return (obj?.userData['building'] as BuildingId) ?? null;
  }

  /** 把每棟建築的標籤點投影到畫面上（百分比），給 HTML 標籤定位 */
  private emitAnchors(): void {
    this.camera.updateMatrixWorld();
    const anchors = {} as Anchors;
    for (const [id, [i, j, h]] of Object.entries(LABEL_SPOTS) as [
      BuildingId,
      [number, number, number],
    ][]) {
      const v = new Vector3(wx(i), h / PX, wz(j)).project(this.camera);
      anchors[id] = {
        x: +(((v.x + 1) / 2) * 100).toFixed(2),
        y: +(((1 - v.y) / 2) * 100).toFixed(2),
      };
    }
    this.opts.onAnchors(anchors);
  }

  // ---------- 場景 ----------

  private buildLights(): void {
    this.scene.add(this.hemi);
    this.sun.position.set(-8, 16, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -11;
    s.right = 11;
    s.top = 11;
    s.bottom = -11;
    s.near = 1;
    s.far = 50;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);
  }

  private buildSea(): void {
    const rand = seeded(7);
    const geo = new PlaneGeometry(90, 90, 36, 36).toNonIndexed();
    const pos = geo.attributes['position'] as BufferAttribute;
    // 同一個頂點在 non-indexed 幾何裡會出現多次，用座標當 key 讓它們一起動，海面才不會裂開
    const jitter = new Map<string, number>();
    for (let k = 0; k < pos.count; k++) {
      const key = `${pos.getX(k).toFixed(2)},${pos.getY(k).toFixed(2)}`;
      if (!jitter.has(key)) jitter.set(key, (rand() - 0.5) * 0.35);
      pos.setZ(k, jitter.get(key)!);
    }
    this.seaBase = Float32Array.from(pos.array as Float32Array);
    this.sea = new Mesh(geo, this.seaMat);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -0.55;
    this.sea.receiveShadow = true;
    this.scene.add(this.sea);
  }

  private buildIsland(): void {
    const rand = seeded(5);
    const ring = (r1: number, r2: number, n = 26, jit = 0.05) =>
      Array.from({ length: n }, (_, k) => {
        const a = (2 * Math.PI * k) / n;
        const r = 1 + (rand() - 0.5) * 2 * jit;
        return [CENTER.i + r1 * r * Math.cos(a), CENTER.j + r2 * r * Math.sin(a)] as const;
      });
    const toShape = (pts: readonly (readonly [number, number])[], scale = 1) => {
      const shape = new Shape();
      pts.forEach(([i, j], k) => {
        const x = wx(CENTER.i + (i - CENTER.i) * scale);
        const y = -wz(CENTER.j + (j - CENTER.j) * scale);
        if (k === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      return shape;
    };
    const outer = ring(7.6, 7.0);
    const layer = (
      shape: Shape,
      depth: number,
      y: number,
      top: MeshLambertMaterial,
      side: MeshLambertMaterial,
    ) => {
      const geo = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const mesh = new Mesh(geo, [top, side]);
      mesh.position.y = y;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    // 沙灘（含崖壁）、草地
    layer(toShape(outer), 1.2, -1.0, mat('#E8D9B0'), mat('#A88B5E'));
    layer(toShape(outer, 0.86), 0.06, 0.2, this.grassMat, this.grassMat);

    // 草地上的淺色碎塊
    const patchMat = mat('#91C983');
    for (let k = 0; k < 26; k++) {
      const i = 1 + rand() * 11;
      const j = 1 + rand() * 10;
      if (((i - 6.5) / 6.2) ** 2 + ((j - 6) / 5.7) ** 2 >= 0.85) continue;
      const patch = new Mesh(new CylinderGeometry(0.45, 0.45, 0.02, 3), patchMat);
      patch.position.set(wx(i), 0.27, wz(j));
      patch.rotation.y = rand() * Math.PI;
      patch.receiveShadow = true;
      this.scene.add(patch);
    }

    // 小路與廣場
    const pathMat = mat('#E6D7B6');
    const plaza = { i: 6.5, j: 6 };
    for (const [ti, tj] of [
      [3.2, 4],
      [9.5, 3],
      [10, 8.2],
      [3.5, 9],
      [6.5, 12.6],
    ]) {
      const len = Math.hypot(ti - plaza.i, tj - plaza.j);
      const path = new Mesh(new BoxGeometry(len, 0.03, 0.9), pathMat);
      path.position.set(wx((ti + plaza.i) / 2), 0.28, wz((tj + plaza.j) / 2));
      path.rotation.y = -Math.atan2(tj - plaza.j, ti - plaza.i);
      path.receiveShadow = true;
      this.scene.add(path);
    }
    const square = new Mesh(new CylinderGeometry(1.4, 1.4, 0.04, 10), pathMat);
    square.position.set(wx(plaza.i), 0.29, wz(plaza.j));
    square.receiveShadow = true;
    this.scene.add(square);

    // 碼頭
    const dock = new Mesh(new BoxGeometry(1, 0.18, 2.4), mat('#B98E5E'));
    dock.position.set(wx(6.5), 0.05, wz(13.4));
    dock.castShadow = dock.receiveShadow = true;
    this.scene.add(dock);

    // 樹
    const leafA = mat('#4E9A57');
    for (const [i, j] of TREES) {
      const tree = new Mesh(new ConeGeometry(0.38, 1.15, 5), leafA);
      tree.position.set(wx(i), 0.85, wz(j));
      tree.rotation.y = rand() * Math.PI;
      tree.castShadow = true;
      this.scene.add(tree);
    }
  }

  private buildBuildings(): void {
    // 霓虹電玩館
    this.building(
      'breakout',
      (g) => {
        const body = box(2.2, 62 / PX, 1.8, '#2B2540');
        g.add(body);
        g.add(place(box(2.2, 0.14, 0.02, '#FF5FA2', true), 0, 62 / PX - 0.35, 0.91));
        g.add(place(new Mesh(new BoxGeometry(0.75, 1.0, 0.02), this.windowMat), -0.55, 0.75, 0.91));
        const sign = new Mesh(
          new PlaneGeometry(1.5, 0.42),
          new MeshBasicMaterial({ map: textTexture('FEVER', '#120E24', '#FFB4D2', '#FF5FA2') }),
        );
        g.add(place(sign, 0.25, 62 / PX + 0.3, 0.6));
      },
      2.2,
      3,
      2.2,
      1.8,
    );

    // 希戟羅之塔＋頂端的骰子
    this.building(
      'sigiroll',
      (g) => {
        const h = 130 / PX;
        g.add(box(1.4, h, 1.4, '#5B4E78'));
        g.add(place(box(0.02, 1.2, 0.6, '#7B4DFF', true), 0.71, h - 1.3, 0));
        this.dice = new Mesh(new OctahedronGeometry(0.42, 0), mat('#9A7BFF'));
        this.dice.userData['baseY'] = h + 0.75;
        this.dice.position.y = h + 0.75;
        this.dice.castShadow = true;
        g.add(this.dice);
      },
      9,
      2.2,
      1.4,
      1.4,
    );

    // 機庫、火箭、地牢入口
    this.building(
      'ninmei',
      (g) => {
        g.add(box(2.2, 46 / PX, 1.6, '#AEB5BD'));
        g.add(place(box(1.4, 1.05, 0.02, '#1B2733'), 0, 0.53, 0.81));
        const rocket = new Group();
        rocket.add(place(cyl(0.22, 1.5, '#E9EEF3'), 0, 0.75, 0));
        rocket.add(place(new Mesh(new ConeGeometry(0.22, 0.45, 6), mat('#FF8A3D')), 0, 1.72, 0));
        for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          const fin = place(
            box(0.05, 0.4, 0.3, '#5DA9FF'),
            Math.cos(a) * 0.24,
            0.2,
            Math.sin(a) * 0.24,
          );
          fin.rotation.y = -a;
          rocket.add(fin);
        }
        g.add(place(rocket, 2.0, 0, -0.2));
        g.add(place(box(1.0, 0.04, 0.8, '#2E2826'), 1.2, 0.02, 2.0));
        g.add(place(box(0.7, 0.05, 0.5, '#120E0C'), 1.2, 0.03, 2.0));
      },
      8.8,
      7.2,
      2.2,
      1.6,
    );

    // 葉山的部屋：小屋、屋頂、腳踏車
    this.building(
      'blog',
      (g) => {
        const h = 34 / PX;
        g.add(box(1.8, h, 1.6, '#E8DFD0'));
        // 屋頂：三角形斷面擠出成三角柱，屋脊沿著 x 方向（跟 2D 插畫一樣）
        const gable = new Shape();
        gable.moveTo(-0.92, 0);
        gable.lineTo(0.92, 0);
        gable.lineTo(0, 0.72);
        gable.closePath();
        const roofGeo = new ExtrudeGeometry(gable, { depth: 2.0, bevelEnabled: false });
        roofGeo.translate(0, 0, -1.0);
        roofGeo.rotateY(Math.PI / 2);
        g.add(place(new Mesh(roofGeo, mat('#D9734E')), 0, h, 0));
        g.add(place(new Mesh(new BoxGeometry(0.5, 0.45, 0.02), this.windowMat), -0.4, 0.5, 0.81));
        const bike = new Group();
        const wheel = new TorusGeometry(0.2, 0.035, 5, 10);
        bike.add(place(new Mesh(wheel, mat('#1B2733')), -0.27, 0.22, 0));
        bike.add(place(new Mesh(wheel, mat('#1B2733')), 0.27, 0.22, 0));
        bike.add(place(box(0.55, 0.05, 0.05, '#1B2733'), 0, 0.38, 0));
        g.add(place(bike, 1.35, 0, 0.5));
      },
      2.6,
      8.2,
      1.8,
      1.6,
    );

    // 施工中的空地（未公開的下一個）
    this.building(
      'lot',
      (g) => {
        g.add(place(box(1.8, 0.05, 1.6, '#CDB892'), 0, 0.03, 0));
        for (let t = 0; t <= 5; t++)
          g.add(place(box(0.06, 0.45, 0.06, '#F2A33B'), -0.9 + (1.8 * t) / 5, 0.23, 0.8));
        g.add(place(box(1.8, 0.05, 0.03, '#F2A33B'), 0, 0.35, 0.8));
        g.add(place(box(0.08, 1.2, 0.08, '#7F5530'), 0, 0.6, 0));
        const sign = new Mesh(
          new PlaneGeometry(0.8, 0.5),
          new MeshBasicMaterial({ map: textTexture('?', '#FFD23F', '#1B2733', '#1B2733', 64) }),
        );
        g.add(place(sign, 0, 1.3, 0.05));
      },
      6.2,
      1.6,
      1.8,
      1.6,
    );

    // 公告欄
    this.building(
      'news',
      (g) => {
        g.add(place(box(0.08, 1.1, 0.08, '#7F5530'), -0.45, 0.55, 0));
        g.add(place(box(0.08, 1.1, 0.08, '#7F5530'), 0.45, 0.55, 0));
        g.add(place(box(1.2, 0.75, 0.08, '#A0703F'), 0, 1.15, 0));
        g.add(place(box(0.35, 0.28, 0.02, '#F7F4EE'), -0.22, 1.2, 0.05));
        g.add(place(box(0.35, 0.34, 0.02, '#FFE27A'), 0.22, 1.12, 0.05));
      },
      7.1,
      10.3,
      1,
      1,
    );
  }

  /** 建築放在格子 (i, j)、佔 w×d 的範圍內；群組原點在底面中心 */
  private building(
    id: BuildingId,
    fill: (g: Group) => void,
    i: number,
    j: number,
    w: number,
    d: number,
  ): void {
    const g = new Group();
    g.userData['building'] = id;
    fill(g);
    // 每個子物件的 y 是相對地面；box() 產生的物件底部對齊 y=0
    g.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
    });
    const y = 0.3;
    g.position.set(wx(i + w / 2), y, wz(j + d / 2));
    this.baseY.set(id, y);
    this.buildings.set(id, g);
    this.scene.add(g);
  }
}

// ---------- 小工具 ----------

/** 底部貼齊 y=0 的方塊 */
function box(w: number, h: number, d: number, color: string, glow = false): Mesh {
  const geo = new BoxGeometry(w, h, d);
  geo.translate(0, h / 2, 0);
  const material = glow ? new MeshBasicMaterial({ color }) : mat(color);
  return new Mesh(geo, material);
}

function cyl(r: number, h: number, color: string): Mesh {
  return new Mesh(new CylinderGeometry(r, r, h, 8), mat(color));
}

function place<T extends Object3D>(obj: T, x: number, y: number, z: number): T {
  obj.position.set(x, y, z);
  return obj;
}

/** 招牌文字：用 canvas 畫一張小貼圖 */
function textTexture(
  text: string,
  bg: string,
  fg: string,
  border: string,
  size = 44,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 64);
  ctx.fillStyle = fg;
  ctx.font = `700 ${size}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 38);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
