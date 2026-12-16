import {
  type Box3,
  BoxGeometry,
  Color,
  Group,
  LinearSRGBColorSpace,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  type Object3D,
  type PerspectiveCamera,
  Plane,
  Raycaster,
  type Scene,
  type Side,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { Scenery, Subject, SubjectKind } from '../../../core/site/photo-score';

/**
 * 按快門那一刻量照片：場景裡每個可能入鏡的東西（景點、史萊姆、寶箱），
 * 在照片上佔多大、在哪、有沒有跑出照片、有沒有被樹或牆擋住。量完交給 photo-score.ts 打分數。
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
}

// ---------------------------------------------------------------- 物件 ID 圖

/**
 * 物件 ID 圖：用很小的解析度把畫面再畫一次，每個東西塗一個代表自己的顏色（編號），
 * 其他東西塗黑（會擋住人，但不算數），再數每種顏色佔幾格：
 * - 看到的格數：照片裡真的看得到的部分（被擋住的不算）
 * - 自己單獨畫一次的格數：不管擋不擋，它在照片裡有多大；畫面外圍多畫一圈，就知道有多少跑出照片
 * 圓的、長的、斜的、一半在鏡頭後面的，都照真正畫出來的樣子算，不用猜外框
 */
/** 照片那一塊畫成幾分之一（1200×800 的照片畫成 120×80 格） */
const ID_SCALE = 10;
/** ID 圖比照片大幾倍（照片在正中間，外圍那一圈是照片外面） */
const WIDE = 2;
/** 方框代替的景點：方框套在東西外面，面積打個折 */
const FILL = 0.7;
/** ID 圖用的圖層：一般畫面看不到；SOLO 是單獨畫一個東西的時候 */
const ID_LAYER = 30;
const SOLO_LAYER = 31;

/** 一種顏色（一個東西）在 ID 圖上的格數；照片範圍內那幾格框起來（照片座標，左上 0、右下 1） */
export interface Tally {
  /** 整張 ID 圖（含照片外面） */
  all: number;
  /** 照片裡面 */
  inside: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export function measure(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  crop: Crop,
  photo: readonly [number, number],
  candidates: readonly Candidate[],
): Subject[] {
  if (!candidates.length) return [];
  const w = Math.round((photo[0] / ID_SCALE) * WIDE);
  const h = Math.round((photo[1] / ID_SCALE) * WIDE);
  const pass = new IdPass(renderer, scene, camera, crop, w, h, candidates);
  try {
    const seen = tally(pass.render(ID_LAYER), w, h);
    const cells = (w / WIDE) * (h / WIDE);
    const subjects: Subject[] = [];
    candidates.forEach((c, i) => {
      const id = i + 1;
      const s = seen.get(id);
      if (!s?.inside) return; // 照片裡完全看不到
      const whole = tally(pass.solo(id), w, h).get(id);
      if (whole) subjects.push(subject(c, s, whole, cells));
    });
    return subjects;
  } finally {
    pass.dispose();
  }
}

/** 數 ID 圖每種顏色有幾格。pixels 是 readPixels 讀出來的 RGBA（由下往上一列列），編號 = R + G×256 */
export function tally(pixels: Uint8Array, w: number, h: number): Map<number, Tally> {
  const out = new Map<number, Tally>();
  const pw = w / WIDE;
  const ph = h / WIDE;
  const mx = (w - pw) / 2;
  const my = (h - ph) / 2;
  for (let y = 0; y < h; y++) {
    const row = h - 1 - y; // 由上往下第幾列
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const id = pixels[k] + pixels[k + 1] * 256;
      if (!id) continue;
      let t = out.get(id);
      if (!t) out.set(id, (t = { all: 0, inside: 0, u0: 1, u1: 0, v0: 1, v1: 0 }));
      t.all++;
      const u = (x - mx) / pw;
      const v = (row - my) / ph;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      t.inside++;
      t.u0 = Math.min(t.u0, u);
      t.u1 = Math.max(t.u1, u + 1 / pw);
      t.v0 = Math.min(t.v0, v);
      t.v1 = Math.max(t.v1, v + 1 / ph);
    }
  }
  return out;
}

/** 一個東西的量法：seen 是全景裡看得到的格子，whole 是它單獨畫的格子，cells 是照片有幾格 */
export function subject(c: Candidate, seen: Tally, whole: Tally, cells: number): Subject {
  return {
    kind: c.kind,
    id: c.id,
    area: (whole.inside / cells) * (c.parts?.length ? 1 : FILL),
    cut: whole.all ? 1 - whole.inside / whole.all : 0,
    x: (whole.u0 + whole.u1) / 2,
    y: (whole.v0 + whole.v1) / 2,
    visible: whole.inside ? Math.min(1, seen.inside / whole.inside) : 0,
  };
}

/**
 * 畫一張 ID 圖要做的事：把場景裡的網格暫時換成純色的材質、搬到 ID 圖層，畫完再全部換回來。
 * 透明的東西（海、雲、光暈）不算擋住，不畫
 */
class IdPass {
  private readonly target: WebGLRenderTarget;
  private readonly cam: PerspectiveCamera;
  private readonly pixels: Uint8Array;
  /** 換掉的網格原本的材質和圖層 */
  private readonly saved = new Map<Mesh, { material: Material | Material[]; mask: number }>();
  private readonly materials = new Map<string, MeshBasicMaterial>();
  /** 方框代替的景點 */
  private readonly proxies = new Group();
  /** 每個編號自己的網格 */
  private readonly own = new Map<number, Mesh[]>();
  /** 畫完要還原的設定 */
  private readonly restore: () => void;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    camera: PerspectiveCamera,
    crop: Crop,
    private readonly w: number,
    private readonly h: number,
    candidates: readonly Candidate[],
  ) {
    this.target = new WebGLRenderTarget(w, h, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: true,
    });
    this.pixels = new Uint8Array(w * h * 4);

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
      const first = Array.isArray(o.material) ? o.material[0] : o.material;
      this.saved.set(o, { material: o.material, mask: o.layers.mask });
      if (!id && (first.transparent || !first.visible || o.userData['decor'])) {
        o.layers.disableAll(); // 透明的不擋人；草皮（decor）的形狀在著色器裡才算，換了材質會整片疊在原點
        return;
      }
      o.layers.set(ID_LAYER);
      o.material = this.paint(id, first.side, this.proxies === o.parent);
      if (id) this.own.set(id, [...(this.own.get(id) ?? []), o]);
    });

    const { background, fog } = scene;
    const clear = renderer.getClearColor(new Color());
    const alpha = renderer.getClearAlpha();
    const target = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    scene.background = null;
    scene.fog = null;
    renderer.setClearColor(0x000000, 1);
    renderer.shadowMap.autoUpdate = false;
    this.restore = () => {
      scene.background = background;
      scene.fog = fog;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(target);
      renderer.shadowMap.autoUpdate = shadows;
    };
  }

  /** 畫一張 ID 圖（layer 是要畫哪個圖層），讀回來 */
  render(layer: number): Uint8Array {
    this.cam.layers.set(layer);
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.cam);
    this.renderer.readRenderTargetPixels(this.target, 0, 0, this.w, this.h, this.pixels);
    return this.pixels;
  }

  /** 只畫某個東西：它不管被誰擋住，在照片裡原本有多大 */
  solo(id: number): Uint8Array {
    const meshes = this.own.get(id) ?? [];
    for (const m of meshes) m.layers.enable(SOLO_LAYER);
    const pixels = this.render(SOLO_LAYER);
    for (const m of meshes) m.layers.disable(SOLO_LAYER);
    return pixels;
  }

  dispose(): void {
    for (const [mesh, { material, mask }] of this.saved) {
      mesh.material = material;
      mesh.layers.mask = mask;
    }
    this.scene.remove(this.proxies);
    for (const p of this.proxies.children) (p as Mesh).geometry.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.target.dispose();
    this.restore();
  }

  /** 編號 id 的純色材質（0 是黑的，擋人但不算數）。顏色不經過色調、霧、色彩空間轉換，畫出來的值就是編號 */
  private paint(id: number, side: Side, proxy: boolean): MeshBasicMaterial {
    const key = `${id}:${side}:${proxy}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new MeshBasicMaterial({ side, fog: false, toneMapped: false, depthWrite: !proxy });
      m.color.setRGB((id & 255) / 255, ((id >> 8) & 255) / 255, 0, LinearSRGBColorSpace);
      this.materials.set(key, m);
    }
    return m;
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

const ray = new Raycaster();

function owns(root: Object3D | undefined, obj: Object3D): boolean {
  for (let o: Object3D | null = obj; o; o = o.parent) if (o === root) return true;
  return false;
}

// ---------------------------------------------------------------- 風景

/** 量風景要用的東西：地面（地形、路）、會擋住視線的東西（整座島：碼頭、建築）、雲；樹 [x, y, z, 樹冠半徑]、花 [x, y, z, 幾朵]、路燈 [x, y, z] */
export interface Landscape {
  ground: readonly Object3D[];
  solid: readonly Object3D[];
  clouds: Object3D | null;
  trees: readonly (readonly number[])[];
  flowers: readonly (readonly number[])[];
  lamps: readonly (readonly number[])[];
}

/** 打射線的格子：橫、直各幾條（照片是直的就反過來） */
const GRID = [8, 6];
/** 射線打多遠（再遠就當作天空） */
const SKY_FAR = 900;
/** 多近的花、路燈才算拍到（再遠就小到看不見） */
const FLOWER_NEAR = 18;
const LAMP_NEAR = 14;
/** 多遠以內的樹算進樹林 */
const TREE_FAR = 90;
const SEA = new Plane(new Vector3(0, 1, 0), 0);

/**
 * 照片裡的風景：從照片上一格格打射線，看打到海、草地、雲，還是什麼都沒打到（天空）；
 * 打到碼頭、建築這些不是風景的東西就不算（不然射線穿過碼頭的木板打到底下的海，會被當成拍大海）；
 * 樹、花、路燈太多太細，射線打不準，改用它們的位置投影到照片上數
 */
export function survey(
  camera: PerspectiveCamera,
  crop: { w: number; h: number },
  land: Landscape,
): Scenery {
  camera.updateMatrixWorld();
  const eye = camera.getWorldPosition(new Vector3());
  const [cols, rows] = crop.w >= crop.h ? GRID : [GRID[1], GRID[0]];
  const tally = { sea: 0, sky: 0, grass: 0, clouds: 0 };
  const targets = [...land.solid, ...(land.clouds ? [land.clouds] : [])];
  const ndc = new Vector2();
  const onSea = new Vector3();
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      ndc.set((((i + 0.5) / cols) * 2 - 1) * crop.w, (1 - ((j + 0.5) / rows) * 2) * crop.h);
      ray.setFromCamera(ndc, camera);
      ray.far = SKY_FAR;
      const hit = ray.intersectObjects(targets, true)[0];
      const sea = ray.ray.intersectPlane(SEA, onSea) ? onSea.distanceTo(eye) : Infinity;
      if (hit && land.clouds && owns(land.clouds, hit.object)) tally.clouds++;
      else if (sea < (hit?.distance ?? Infinity) && sea < SKY_FAR) tally.sea++;
      else if (!hit) tally.sky++;
      else if (land.ground.some((g) => owns(g, hit.object)) && isGrass(hit.object, hit.face?.a))
        tally.grass++;
    }
  const n = cols * rows;

  // 投影到照片上（0～1）；在背後、照片外是 null
  const q = new Vector3();
  const inPhoto = (x: number, y: number, z: number) => {
    q.set(x, y, z).project(camera);
    const u = (q.x / crop.w + 1) / 2;
    const w = (1 - q.y / crop.h) / 2;
    return q.z < 1 && u >= 0 && u <= 1 && w >= 0 && w <= 1;
  };
  const halfH = Math.tan(MathUtils.degToRad(camera.getEffectiveFOV()) / 2) * crop.h; // 照片半高（距離 1 的地方）
  const aspect = (crop.w / crop.h) * camera.aspect; // 照片的寬高比
  let trees = 0;
  for (const [x, y, z, r] of land.trees) {
    const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    if (d > TREE_FAR || !inPhoto(x, y, z)) continue;
    const size = r / (d * halfH); // 樹冠半徑是照片半高的幾倍
    trees += (Math.PI * size * size) / (4 * aspect); // 樹冠圓佔照片面積的比例
  }
  let flowers = 0;
  for (const [x, y, z, count] of land.flowers) {
    if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) <= FLOWER_NEAR && inPhoto(x, y, z))
      flowers += count;
  }
  let lamps = 0;
  for (const [x, y, z] of land.lamps) {
    if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) <= LAMP_NEAR && inPhoto(x, y, z)) lamps++;
  }
  return {
    sea: tally.sea / n,
    sky: tally.sky / n,
    grass: tally.grass / n,
    clouds: tally.clouds / n,
    trees: Math.min(1, trees),
    flowers,
    lamps,
  };
}

/** 打到的地面是不是草地：地形的頂點顏色綠綠的（沙灘、泥土、路偏黃） */
function isGrass(obj: Object3D, vertex: number | undefined): boolean {
  if (!(obj instanceof Mesh) || vertex === undefined) return false;
  const color = obj.geometry.attributes['color'];
  if (!color) return false;
  return color.getY(vertex) > color.getX(vertex) * 1.2;
}
