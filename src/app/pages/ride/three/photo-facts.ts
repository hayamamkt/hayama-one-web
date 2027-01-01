import {
  type Box3,
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  LinearSRGBColorSpace,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  type Side,
  SkinnedMesh,
  type Texture,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Scenery, SceneryKind, Subject, SubjectKind } from '../../../core/site/photo-score';

/**
 * 按快門那一刻量照片：場景裡每個可能入鏡的東西（景點、史萊姆、寶箱），
 * 在照片上佔多大、在哪、有沒有跑出照片、有沒有被樹或牆擋住。
 * 順便數照片裡的風景：海、天空、雲、草地、沙灘、路、樹、花、石頭、路燈、樓梯各佔多少。
 * 量完交給 photo-score.ts 打分數。
 *
 * 照片是從畫面正中間裁出來的一塊（3:2），crop 是那一塊佔整個畫面寬、高的比例。
 */
/** 照片的大小（3:2） */
export const PHOTO_W = 1200;
export const PHOTO_H = 800;

export type Crop = { w: number; h: number };

export interface Candidate {
  kind: SubjectKind;
  id?: string;
  /** 這個東西自己的物件：照它們真正的形狀量 */
  parts?: readonly Object3D[];
  /** 沒有物件的景點（只知道大概在哪）：用這個方框代替 */
  box?: Box3;
  /** 正在發光（螢火蟲） */
  lit?: boolean;
}

// ---------------------------------------------------------------- 物件 ID 圖

/**
 * 物件 ID 圖：用很小的解析度把畫面再畫一次，每個東西塗一個代表自己的顏色，再數每種顏色佔幾格。
 * 一格的紅、綠是「哪個東西」（編號，0 是不算數的東西，會擋住人），藍是「哪種風景」（SCENERY_CODE）：
 * - 看到的格數：照片裡真的看得到的部分（被擋住的不算；被同一種東西擋住算看得到，向日葵擋向日葵）
 * - 自己單獨畫一次的格數：不管擋不擋，它在照片裡有多大；畫面外圍多畫一圈，就知道有多少跑出照片
 * - 藍色的格數：照片裡每種風景佔多少；什麼都沒畫到（全黑）是天空
 * 圓的、長的、斜的、一半在鏡頭後面的，都照真正畫出來的樣子算，不用猜外框
 */
/** 照片那一塊畫成幾分之一（1200×800 的照片畫成 150×100 格；路燈桿、向日葵的莖才不會細到不見） */
const ID_SCALE = 8;
/** ID 圖比照片大幾倍（照片在正中間，外圍那一圈是照片外面） */
const WIDE = 2;
/** 方框代替的景點：方框套在東西外面，面積打個折 */
const FILL = 0.7;
/** 單獨畫的拼圖：一排、一列各放幾張 */
const SHEET = 4;
/** 熱身時最多等著色器多久（毫秒） */
const PATIENCE = 8000;
/** ID 圖用的圖層：一般畫面看不到；SOLO 是單獨畫一個東西的時候 */
const ID_LAYER = 30;
const SOLO_LAYER = 31;

/**
 * 風景的種類在 ID 圖上的藍色值。物件身上（或它的上層）userData.scenery 寫著它是哪種風景
 * （蓋島時取的名字由 scenery-tags.ts 翻成這個）；ground 是地形：草地、沙灘、路要看每個點的顏色和高度，
 * 交給著色器分。沒寫的東西是 other（擋人，但不算風景）
 */
export type SceneryTag = SceneryKind | 'ground';
const KINDS: readonly SceneryKind[] = [
  'sea',
  'clouds',
  'grass',
  'beach',
  'road',
  'trees',
  'flowers',
  'rocks',
  'lamps',
  'stairs',
  'buildings',
];
/** 0 是天空（什麼都沒畫到），1 是不算風景的東西，2 開始照 KINDS 的順序 */
const OTHER = 1;
export const SCENERY_CODE = new Map<SceneryKind, number>(KINDS.map((k, i) => [k, i + 2]));
/** 地形的頂點顏色綠綠的是草地；不綠、又比這個高度低的是沙灘，其他是路（步道、廣場） */
const BEACH_TOP = 0.9;

/** 一種顏色（一個東西）在 ID 圖上的格數；照片範圍內那幾格框起來（照片座標，左上 0、右下 1） */
export interface Tally {
  /** 整張 ID 圖（含照片外面） */
  all: number;
  /** 照片裡面 */
  inside: number;
  /** 照片中間那格（九宮格的正中間） */
  core: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** 量好的照片：入鏡的東西、風景 */
export interface Measured {
  subjects: Subject[];
  scenery: Scenery;
}

/**
 * 拍照用的量尺。材質和畫布整趟都留著：每拍一張就重做的話，顯示卡每次都要重編二十幾個著色器，
 * 按下快門會頓一下。進場時先呼叫 warm 熱身，第一張也不用等
 */
export class PhotoMeter {
  private readonly materials = new IdMaterials();
  /** 全景：照片和它外圍的一圈 */
  private readonly view = idTarget();
  /** 單獨畫的那些拼成一大張，一次讀回來（每讀一次都要停下來等顯示卡） */
  private readonly sheet = idTarget();

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
  ) {}

  measure(
    camera: PerspectiveCamera,
    crop: Crop,
    photo: readonly [number, number],
    candidates: readonly Candidate[],
  ): Measured {
    const w = Math.round((photo[0] / ID_SCALE) * WIDE);
    const h = Math.round((photo[1] / ID_SCALE) * WIDE);
    this.view.setSize(w, h);
    this.sheet.setSize(w * SHEET, h * SHEET);
    const pass = this.pass(camera, crop, candidates);
    try {
      const all = pass.overview(this.view);
      const seen = tally(all, w, h);
      const cells = (w / WIDE) * (h / WIDE);
      // 同一種東西（同樣的 kind、id）互相擋住不算擋住
      const group = candidates.map((c) =>
        c.kind === 'thing' || c.kind === 'slime' ? `${c.kind}:${c.id ?? ''}` : null,
      );
      // 照片裡完全看不到的不用量
      const ids = candidates.map((_, i) => i + 1).filter((id) => seen.get(id)?.inside);
      const solos = pass.solos(this.sheet, ids, w, h);
      const subjects: Subject[] = [];
      ids.forEach((id, n) => {
        const whole = tally(solos[n], w, h).get(id);
        if (!whole) return;
        const mine = group[id - 1];
        const same = (other: number) => other === id || (!!mine && group[other - 1] === mine);
        const clear = overlap(solos[n], all, w, h, id, same);
        subjects.push(subject(candidates[id - 1], seen.get(id)!, whole, cells, clear));
      });
      return { subjects, scenery: sceneryOf(all, w, h) };
    } finally {
      pass.restore();
    }
  }

  /** 熱身：著色器先在背景編好，再每種偷偷畫一次（顯示卡第一次用某個著色器也要準備） */
  async warm(camera: PerspectiveCamera, candidates: readonly Candidate[]): Promise<void> {
    const first = this.pass(camera, { w: 1, h: 1 }, candidates);
    first.compile(this.view);
    first.restore();
    const programs = [...(this.renderer.info.programs ?? [])] as unknown as {
      isReady(): boolean;
    }[];
    const until = performance.now() + PATIENCE;
    while (!programs.every((p) => p.isReady()) && performance.now() < until)
      await new Promise((done) => setTimeout(done, 50));
    if (this.disposed) return;
    const second = this.pass(camera, { w: 1, h: 1 }, candidates);
    second.rehearse(this.view);
    second.restore();
  }

  private disposed = false;

  dispose(): void {
    this.disposed = true;
    this.materials.dispose();
    this.view.dispose();
    this.sheet.dispose();
  }

  private pass(camera: PerspectiveCamera, crop: Crop, candidates: readonly Candidate[]): IdPass {
    return new IdPass(this.renderer, this.scene, this.materials, camera, crop, candidates);
  }
}

/** 照片範圍：ID 圖 w × h 格，照片在正中間；x、y 是由上往下的格子座標，回傳照片座標（0～1） */
function frame(w: number, h: number) {
  const pw = w / WIDE;
  const ph = h / WIDE;
  const mx = (w - pw) / 2;
  const my = (h - ph) / 2;
  return { pw, ph, uv: (x: number, row: number) => [(x - mx) / pw, (row - my) / ph] as const };
}

const inPhoto = (u: number, v: number) => u >= 0 && u < 1 && v >= 0 && v < 1;
/** 照片中間那格（取景框九宮格的正中間）：落在這裡的，是拍的人瞄準的東西 */
const inCore = (u: number, v: number) => u >= 1 / 3 && u < 2 / 3 && v >= 1 / 3 && v < 2 / 3;

/**
 * 單獨畫 id 那張（solo）跟全景（all）疊起來：照片裡 id 的格子，有幾格在全景裡是自己（或同一種東西 same）。
 * 就是「沒被別的東西擋住」的格數
 */
export function overlap(
  solo: Uint8Array,
  all: Uint8Array,
  w: number,
  h: number,
  id: number,
  same: (other: number) => boolean,
): number {
  const { uv } = frame(w, h);
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (solo[k] + solo[k + 1] * 256 !== id) continue;
      const [u, v] = uv(x, h - 1 - y);
      if (!inPhoto(u, v)) continue;
      const other = all[k] + all[k + 1] * 256;
      if (other && same(other)) n++;
    }
  }
  return n;
}

/** 數照片裡每種風景佔幾成（藍色值）；什麼都沒畫到的格子是天空 */
export function sceneryOf(pixels: Uint8Array, w: number, h: number): Scenery {
  const { pw, ph, uv } = frame(w, h);
  const counts = new Map<number, number>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = uv(x, h - 1 - y);
      if (!inPhoto(u, v)) continue;
      const k = (y * w + x) * 4;
      // 天空：紅綠藍都是 0（清空的顏色）
      const code = pixels[k] || pixels[k + 1] || pixels[k + 2] ? pixels[k + 2] : 0;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  const cells = pw * ph;
  const out: Scenery = { sky: (counts.get(0) ?? 0) / cells };
  for (const [kind, code] of SCENERY_CODE) {
    const n = counts.get(code);
    if (n) out[kind] = n / cells;
  }
  return out;
}

/** 數 ID 圖每種顏色有幾格。pixels 是 readPixels 讀出來的 RGBA（由下往上一列列），編號 = R + G×256 */
export function tally(pixels: Uint8Array, w: number, h: number): Map<number, Tally> {
  const out = new Map<number, Tally>();
  const { pw, ph, uv } = frame(w, h);
  for (let y = 0; y < h; y++) {
    const row = h - 1 - y; // 由上往下第幾列
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const id = pixels[k] + pixels[k + 1] * 256;
      if (!id) continue;
      let t = out.get(id);
      if (!t) out.set(id, (t = { all: 0, inside: 0, core: 0, u0: 1, u1: 0, v0: 1, v1: 0 }));
      t.all++;
      const [u, v] = uv(x, row);
      if (!inPhoto(u, v)) continue;
      t.inside++;
      if (inCore(u, v)) t.core++;
      t.u0 = Math.min(t.u0, u);
      t.u1 = Math.max(t.u1, u + 1 / pw);
      t.v0 = Math.min(t.v0, v);
      t.v1 = Math.max(t.v1, v + 1 / ph);
    }
  }
  return out;
}

/**
 * 一個東西的量法：seen 是全景裡看得到的格子，whole 是它單獨畫的格子，cells 是照片有幾格；
 * clear 是沒被別的東西擋住的格數（被同一種東西擋住也算沒擋住），沒給就是 seen 的格數
 */
export function subject(
  c: Candidate,
  seen: Tally,
  whole: Tally,
  cells: number,
  clear = seen.inside,
): Subject {
  return {
    kind: c.kind,
    id: c.id,
    area: (whole.inside / cells) * (c.parts?.length ? 1 : FILL),
    cut: whole.all ? 1 - whole.inside / whole.all : 0,
    x: (whole.u0 + whole.u1) / 2,
    y: (whole.v0 + whole.v1) / 2,
    visible: whole.inside ? Math.min(1, clear / whole.inside) : 0,
    core: seen.inside ? seen.core / seen.inside : 0,
    ...(c.lit && { lit: true }),
  };
}

/**
 * 畫一張 ID 圖要做的事：把場景裡的網格暫時換成純色的材質、搬到 ID 圖層，畫完再全部換回來。
 * 透明的東西（光暈、玻璃）不算擋住，不畫；海、雲雖然是透明的，但它們是風景，照樣畫。
 * 有貼圖鏤空的葉子照貼圖的形狀畫，不會變成一片片方形
 */
class IdPass {
  private readonly cam: PerspectiveCamera;
  /** 換掉的網格原本的材質和圖層 */
  private readonly saved = new Map<Mesh, { material: Material | Material[]; mask: number }>();
  /** 方框代替的景點 */
  private readonly proxies = new Group();
  /** 每個編號自己的網格 */
  private readonly own = new Map<number, Mesh[]>();
  /** 畫完要還原的設定 */
  private readonly resetRenderer: () => void;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    materials: IdMaterials,
    camera: PerspectiveCamera,
    crop: Crop,
    candidates: readonly Candidate[],
  ) {
    // 同一個鏡頭，只是看得更廣：照片那一塊縮到正中間，外圍是照片外面
    camera.updateMatrixWorld();
    this.cam = camera.clone();
    this.cam.matrixWorldAutoUpdate = false;
    this.cam.matrixWorld.copy(camera.matrixWorld);
    this.cam.matrixWorldInverse.copy(camera.matrixWorldInverse);
    this.cam.projectionMatrix
      .copy(camera.projectionMatrix)
      .premultiply(new Matrix4().makeScale(1 / (crop.w * WIDE), 1 / (crop.h * WIDE), 1));
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();

    // 誰是誰：同一個網格屬於好幾個東西時，排在後面的贏（景點前面停的腳踏車算腳踏車）
    const owner = new Map<Mesh, number>();
    candidates.forEach((c, i) => {
      if (c.parts?.length) {
        for (const part of c.parts)
          part.traverseVisible((o) => {
            if (o instanceof Mesh) owner.set(o, i + 1);
          });
      } else if (c.box) {
        owner.set(this.proxy(c.box), i + 1);
      }
    });
    scene.add(this.proxies);

    scene.traverseVisible((o) => {
      if (!(o instanceof Mesh)) return;
      const id = owner.get(o) ?? 0;
      const tag = tagOf(o);
      const first = Array.isArray(o.material) ? o.material[0] : o.material;
      this.saved.set(o, { material: o.material, mask: o.layers.mask });
      if (o.userData['decor'] || (!id && !tag && (first.transparent || !first.visible))) {
        o.layers.disableAll(); // 透明的不擋人；草皮（decor）的形狀在著色器裡才算，換了材質會整片疊在原點
        return;
      }
      o.layers.set(ID_LAYER);
      o.material =
        tag === 'ground'
          ? materials.ground(id)
          : materials.paint(
              id,
              tag ? SCENERY_CODE.get(tag)! : OTHER,
              first,
              this.proxies === o.parent,
            );
      if (id) this.own.set(id, [...(this.own.get(id) ?? []), o]);
    });

    const { background, fog } = scene;
    const clear = renderer.getClearColor(new Color());
    const alpha = renderer.getClearAlpha();
    const target = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const autoClear = renderer.autoClear;
    scene.background = null;
    scene.fog = null;
    renderer.setClearColor(0x000000, 1);
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    this.resetRenderer = () => {
      scene.background = background;
      scene.fog = fog;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(target);
      renderer.shadowMap.autoUpdate = shadows;
      renderer.autoClear = autoClear;
    };
  }

  /** 全景：每個東西塗上自己的編號 */
  overview(target: WebGLRenderTarget): Uint8Array {
    const { width: w, height: h } = target;
    this.cam.layers.set(ID_LAYER);
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.cam);
    return this.read(target, w, h);
  }

  /** 每個東西單獨畫一張（w × h）：它不管被誰擋住，在照片裡原本有多大 */
  solos(sheet: WebGLRenderTarget, ids: readonly number[], w: number, h: number): Uint8Array[] {
    const out: Uint8Array[] = [];
    const room = SHEET * SHEET;
    sheet.scissorTest = true;
    for (let from = 0; from < ids.length; from += room) {
      const some = ids.slice(from, from + room);
      some.forEach((id, n) => {
        const at = [(n % SHEET) * w, Math.floor(n / SHEET) * h, w, h] as const;
        sheet.viewport.set(...at);
        sheet.scissor.set(...at);
        this.renderer.setRenderTarget(sheet);
        this.renderer.clear();
        this.draw(this.own.get(id) ?? []);
      });
      const pixels = this.read(sheet, w * SHEET, h * Math.ceil(some.length / SHEET));
      some.forEach((_, n) => out.push(tile(pixels, n, w, h)));
    }
    return out;
  }

  /** 著色器先送去編，不等它 */
  compile(target: WebGLRenderTarget): void {
    this.renderer.setRenderTarget(target);
    this.cam.layers.set(SOLO_LAYER);
    for (const m of this.onePerShader()) this.renderer.compile(m, this.cam);
  }

  /** 每種著色器都畫一次，畫在看不到的地方 */
  rehearse(target: WebGLRenderTarget): void {
    this.renderer.setRenderTarget(target);
    const meshes = this.onePerShader();
    const culled = meshes.map((m) => m.frustumCulled);
    for (const m of meshes) m.frustumCulled = false;
    this.draw(meshes);
    meshes.forEach((m, i) => (m.frustumCulled = culled[i]));
  }

  /** 材質、圖層、畫布都換回原本的 */
  restore(): void {
    for (const [mesh, { material, mask }] of this.saved) {
      mesh.material = material;
      mesh.layers.mask = mask;
    }
    this.scene.remove(this.proxies);
    for (const p of this.proxies.children) (p as Mesh).geometry.dispose();
    this.resetRenderer();
  }

  /** 只畫這幾個網格，不用把整座島走一遍 */
  private draw(meshes: readonly Mesh[]): void {
    this.cam.layers.set(SOLO_LAYER);
    for (const m of meshes) {
      m.layers.enable(SOLO_LAYER);
      this.renderer.render(m, this.cam);
      m.layers.disable(SOLO_LAYER);
    }
  }

  private read(target: WebGLRenderTarget, w: number, h: number): Uint8Array {
    const pixels = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    return pixels;
  }

  /** 每種著色器挑一個用它的網格：材質的種類，加上網格是不是會動、一次畫很多個、帶了哪些資料 */
  private onePerShader(): Mesh[] {
    const picked = new Map<string, Mesh>();
    for (const m of this.saved.keys()) {
      if (!m.layers.isEnabled(ID_LAYER)) continue;
      const material = m.material as Material;
      const instanced = m instanceof InstancedMesh && (m.instanceColor ? 'color' : 'plain');
      const key = [
        material.type,
        material.side,
        (material as MeshBasicMaterial).map?.uuid,
        m instanceof SkinnedMesh,
        instanced,
        Object.keys(m.geometry.attributes),
        Object.keys(m.geometry.morphAttributes),
      ].join();
      if (!picked.has(key)) picked.set(key, m);
    }
    return [...picked.values()];
  }

  /**
   * 方框代替的景點：一個看不見的盒子。最後才畫、不寫深度，
   * 才不會擋住盒子裡真正的建築，又會被前面的樹擋住
   */
  private proxy(box: Box3): Mesh {
    const size = box.getSize(new Vector3());
    const mesh = new Mesh(new BoxGeometry(size.x, size.y, size.z));
    box.getCenter(mesh.position);
    mesh.renderOrder = 1;
    this.proxies.add(mesh);
    mesh.updateMatrixWorld();
    return mesh;
  }
}

/** 從拼圖裡剪出第 n 張 */
export function tile(sheet: Uint8Array, n: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  const row = w * 4;
  const from = Math.floor(n / SHEET) * h * row * SHEET + (n % SHEET) * row;
  for (let y = 0; y < h; y++) {
    const at = from + y * row * SHEET;
    out.set(sheet.subarray(at, at + row), y * row);
  }
  return out;
}

function idTarget(): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: true,
  });
}

/** ID 圖的材質，做過的留著下次用 */
class IdMaterials {
  private readonly made = new Map<string, Material>();

  dispose(): void {
    for (const m of this.made.values()) m.dispose();
    this.made.clear();
  }

  /**
   * 編號 id、風景 code 的純色材質（id 0 擋人但不算數）。顏色不經過色調、霧、色彩空間轉換，畫出來的值就是編號。
   * 原本的材質用貼圖鏤空（葉子）：照樣鏤空，只是不上貼圖的顏色
   */
  paint(id: number, code: number, original: Material, proxy: boolean): Material {
    const cutout = cutoutOf(original);
    const side: Side = original.side;
    const key = `${id}:${code}:${side}:${proxy}:${cutout?.map.uuid ?? ''}`;
    let m = this.made.get(key);
    if (!m) {
      const basic = new MeshBasicMaterial({
        side,
        fog: false,
        toneMapped: false,
        depthWrite: !proxy,
      });
      basic.color.setRGB(
        (id & 255) / 255,
        ((id >> 8) & 255) / 255,
        code / 255,
        LinearSRGBColorSpace,
      );
      if (cutout) {
        basic.map = cutout.map;
        basic.alphaTest = cutout.alphaTest;
        // 只拿貼圖的透明度來鏤空，顏色維持編號
        basic.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            '#ifdef USE_MAP\n  diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif',
          );
        };
        basic.customProgramCacheKey = () => 'id-cutout';
      }
      m = basic;
      this.made.set(key, m);
    }
    return m;
  }

  /**
   * 地形：每個點是草地、沙灘還是路，看頂點顏色（綠綠的是草地）和高度（低的是沙灘），在著色器裡分。
   * 頂點顏色照原始的數字比（跟蓋島時寫進去的一樣），不轉色彩空間
   */
  ground(id: number): Material {
    const key = `ground:${id}`;
    let m = this.made.get(key);
    if (!m) {
      m = new ShaderMaterial({
        uniforms: {
          id: { value: [(id & 255) / 255, ((id >> 8) & 255) / 255] },
          grass: { value: SCENERY_CODE.get('grass')! / 255 },
          beach: { value: SCENERY_CODE.get('beach')! / 255 },
          road: { value: SCENERY_CODE.get('road')! / 255 },
          beachTop: { value: BEACH_TOP },
        },
        vertexShader: `
          attribute vec3 color;
          varying vec3 vTint;
          varying float vHeight;
          void main() {
            vTint = color;
            vec4 world = modelMatrix * vec4(position, 1.0);
            vHeight = world.y;
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: `
          uniform vec2 id;
          uniform float grass;
          uniform float beach;
          uniform float road;
          uniform float beachTop;
          varying vec3 vTint;
          varying float vHeight;
          void main() {
            float kind = vTint.g > vTint.r * 1.2 ? grass : (vHeight < beachTop ? beach : road);
            gl_FragColor = vec4(id, kind, 1.0);
          }`,
      });
      this.made.set(key, m);
    }
    return m;
  }
}

/** 這個網格是哪種風景：自己或上層第一個寫了 userData.scenery 的 */
function tagOf(obj: Object3D): SceneryTag | null {
  for (let o: Object3D | null = obj; o; o = o.parent) {
    const tag = o.userData['scenery'] as SceneryTag | undefined;
    if (tag) return tag;
  }
  return null;
}

/** 原本的材質是不是用貼圖鏤空（葉子、花瓣）：是的話回傳貼圖和門檻 */
function cutoutOf(m: Material): { map: Texture; alphaTest: number } | null {
  const map = (m as Material & { map?: Texture | null }).map;
  if (!map || (m.alphaTest <= 0 && !m.transparent)) return null;
  return { map, alphaTest: Math.max(m.alphaTest, 0.5) };
}
