import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadMob } from '../../../shared/three/mob-loader';

/**
 * 碼頭邊的吊飾架（試做）：一座木架掛 12 塊牌子，每塊牌子底下掛 3 個吊飾，掛滿是 36 個。
 *
 * 吊飾是島上的模型縮小、姿勢定住，頭上加金色的帽扣、圓環和一條繩子。模型本來有十幾個零件，
 * 這裡併成兩個網格（不透明的、半透明的外皮），再用 GPU instancing 一次畫完，所以掛 1 個和掛 36 個
 * 都只有兩次繪製（外皮投影再加一次）。
 *
 * 每個吊飾是一支小單擺：海風一陣一陣吹，腳踏車從旁邊騎過去會帶起一陣風，騎越快晃越大。
 */

/** 一排幾塊牌子、幾排、一塊掛幾個 */
const COLS = 4;
const ROWS = 3;
const PER_PLATE = 3;
export const CHARM_SLOTS = COLS * ROWS * PER_PLATE;

/**
 * 架子的中心：下碼頭後的右邊沙灘。跟拍鏡頭偏車子右邊，手機直拿時畫面很窄，放左邊會跑出畫面；
 * 架子平行碼頭的話一眼只看得到最前面幾個，所以轉 45 度，正面（+z）迎著從海邊騎過來的人
 */
const AT = new Vector3(-32.3, 0, 46.7);
const FACING = -Math.PI / 4;

/** 吊飾本體多高、從掛鉤到頭頂的繩子多長（世界單位，1 大約 1.2 公尺） */
const BODY = 0.37;
const CORD = 0.24;
/** 相鄰吊飾、相鄰牌子、相鄰兩排隔多遠；最上面一排的掛鉤多高 */
const GAP = 0.72;
const PLATE = PER_PLATE * GAP + 0.1;
const ROW = 0.96;
const TOP = 3.75;
/** 吊飾再往碼頭轉一點，臉才對著騎過來的人 */
const TURN = 0.25;

/** 單擺：回復力、阻尼、最多擺多大（弧度） */
const PULL = 15;
const DAMP = 0.9;
const SWING_MAX = 0.6;
/** 腳踏車多近會帶起風、多大 */
const BIKE_NEAR = 7;
const BIKE_WIND = 1.1;
/** 剛掛上去彈一下要幾秒 */
const POP = 0.35;

interface Charm {
  hook: Vector3;
  /** 前後（繞架子的 x 軸）、左右（繞 z 軸）的角度和角速度 */
  tilt: number;
  roll: number;
  vTilt: number;
  vRoll: number;
  /** 每個擺得快慢不太一樣，才不會整齊得像閱兵 */
  pull: number;
  phase: number;
  /** 掛上去多久了 */
  age: number;
}

export class CharmRack {
  readonly root = new Group();
  private readonly charms: Charm[] = [];
  private count = 0;
  /** 上一格腳踏車在哪（架子的座標） */
  private lastBike: Vector3 | null = null;
  private readonly bikeAt = new Vector3();

  private constructor(private readonly meshes: InstancedMesh[]) {
    this.root.name = 'charm_rack';
    this.root.position.copy(AT);
    this.root.rotation.y = FACING;
    this.root.add(buildRack(), ...meshes);
    for (const hook of hooks()) {
      this.charms.push({
        hook,
        tilt: 0,
        roll: 0,
        vTilt: 0,
        vRoll: 0,
        pull: PULL * MathUtils.lerp(0.85, 1.15, Math.random()),
        phase: Math.random() * Math.PI * 2,
        age: Infinity,
      });
    }
    this.show(0);
  }

  static async load(): Promise<CharmRack> {
    const model = await loadMob('slime');
    return new CharmRack(buildCharm(model));
  }

  /** 掛著幾個 */
  get hung(): number {
    return this.count;
  }

  /** 掛 n 個，立刻出現 */
  show(n: number): void {
    this.count = MathUtils.clamp(n, 0, CHARM_SLOTS);
    for (const m of this.meshes) {
      m.count = this.count;
      m.visible = this.count > 0;
    }
    this.pose();
  }

  /** 換到一個新的：掛到下一個空位，彈一下再晃個幾秒。掛滿了回傳 false */
  hang(): boolean {
    if (this.count >= CHARM_SLOTS) return false;
    const c = this.charms[this.count];
    [c.age, c.tilt, c.roll, c.vTilt, c.vRoll] = [0, 0.35, 0.25, 0, 2];
    this.show(this.count + 1);
    return true;
  }

  /** 近看：鏡頭放哪、看哪裡（看最後掛上去的那個） */
  closeUp(pos: Vector3, look: Vector3): void {
    const { hook } = this.charms[Math.max(0, this.count - 1)];
    look.set(hook.x, hook.y - CORD - BODY * 0.45, hook.z);
    pos.set(look.x + Math.sin(TURN) * 1.9, look.y + 0.12, look.z + Math.cos(TURN) * 1.9);
    this.root.updateWorldMatrix(true, false);
    this.root.localToWorld(look);
    this.root.localToWorld(pos);
  }

  /** 每一格。bike 是腳踏車的位置，速度從兩格的距離算 */
  update(t: number, dt: number, bike: Vector3): void {
    if (dt <= 0) return;
    this.root.updateWorldMatrix(true, false);
    const at = this.root.worldToLocal(this.bikeAt.copy(bike));
    const moved = this.lastBike?.distanceTo(at) ?? 0;
    const along = Math.sign(at.x - (this.lastBike?.x ?? at.x));
    (this.lastBike ??= new Vector3()).copy(at);
    // 風跟車速走，瞬間移動（重新開始）不算
    const speed = moved < 2 ? moved / dt : 0;
    // 一格最多算 1/60 秒，畫面慢的時候單擺才不會越算越大
    const steps = Math.ceil(dt * 60);
    const h = dt / steps;
    for (let i = 0; i < this.count; i++) {
      const c = this.charms[i];
      c.age += dt;
      const gust = 0.55 + 0.45 * Math.sin(t * 0.37 + c.hook.x * 0.25);
      const flutter = Math.sin(t * 2.6 + c.phase) + 0.6 * Math.sin(t * 4.1 + c.phase * 2);
      const near = Math.max(0, 1 - Math.hypot(c.hook.x - at.x, c.hook.z - at.z) / BIKE_NEAR);
      const push = speed * near * BIKE_WIND;
      const windTilt = gust * (0.5 + 0.55 * flutter);
      const windRoll = gust * (0.7 + 0.8 * Math.sin(t * 3.3 + c.phase)) + push * along;
      for (let s = 0; s < steps; s++) {
        c.vTilt += (windTilt - push * 0.35 - c.pull * c.tilt - DAMP * c.vTilt) * h;
        c.vRoll += (windRoll - c.pull * c.roll - DAMP * c.vRoll) * h;
        c.tilt = MathUtils.clamp(c.tilt + c.vTilt * h, -SWING_MAX, SWING_MAX);
        c.roll = MathUtils.clamp(c.roll + c.vRoll * h, -SWING_MAX, SWING_MAX);
      }
    }
    this.pose();
  }

  /** 把每個吊飾的角度寫進 instancing 的矩陣 */
  private pose(): void {
    for (let i = 0; i < this.count; i++) {
      const c = this.charms[i];
      SWING.setFromEuler(EULER.set(c.tilt, 0, c.roll));
      SWING.multiply(FACE);
      const k = c.age < POP ? MathUtils.lerp(0.3, 1, easeOutBack(c.age / POP)) : 1;
      MATRIX.compose(c.hook, SWING, SCALE.setScalar(k));
      for (const m of this.meshes) m.setMatrixAt(i, MATRIX);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}

const EULER = new Euler();
const SWING = new Quaternion();
const FACE = new Quaternion().setFromEuler(new Euler(0, TURN, 0));
const SCALE = new Vector3();
const MATRIX = new Matrix4();

function easeOutBack(x: number): number {
  const c = 1.7;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
}

/** 掛鉤的位置：從中間那排靠路的牌子開始（手機直拿也看得到），一塊掛滿再換下一塊 */
function hooks(): Vector3[] {
  const out: Vector3[] = [];
  for (const row of [1, 0, 2])
    for (let col = 0; col < COLS; col++)
      for (let k = 0; k < PER_PLATE; k++)
        out.push(
          new Vector3(plateX(col) + (k - (PER_PLATE - 1) / 2) * GAP, TOP - row * ROW, HOOK_Z),
        );
  return out;
}

const HOOK_Z = 0.2;

function plateX(col: number): number {
  return (col - (COLS - 1) / 2) * PLATE;
}

// ---------------------------------------------------------------- 吊飾

/**
 * 模型併成兩個網格，原點是掛鉤（吊飾垂在底下）：
 * - 不透明的零件（臉、腮紅、泡泡、核心、描邊、內壁）加上金屬扣環和繩子，顏色和自發光寫進頂點
 * - 半透明的外皮，像樹脂一樣有一點反光
 */
function buildCharm(model: Object3D): InstancedMesh[] {
  model.updateMatrixWorld(true);
  const solid: BufferGeometry[] = [];
  const skins: BufferGeometry[] = [];
  let skin: MeshLambertMaterial | null = null;
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshLambertMaterial;
    const g = plain(o.geometry).applyMatrix4(o.matrixWorld);
    if (m.transparent) {
      skins.push(g);
      skin = m;
    } else {
      solid.push(paint(g, m.color, m.emissive));
    }
  });
  const body = mergeGeometries(skins);
  body.computeBoundingBox();
  const box = body.boundingBox!;
  const k = BODY / (box.max.y - box.min.y);
  const top = crown(body);
  // 頭頂放到繩子底下
  const place = new Matrix4()
    .makeTranslation(0, -CORD, 0)
    .multiply(new Matrix4().makeScale(k, k, k))
    .multiply(new Matrix4().makeTranslation(-top.x, -top.y, -top.z));
  body.applyMatrix4(place);
  solid.forEach((g) => g.applyMatrix4(place));
  solid.push(...buildFittings());

  const opaque = new MeshLambertMaterial({ vertexColors: true });
  opaque.onBeforeCompile = (shader) => {
    // 自發光每個零件不一樣（腮紅、眼睛的亮點），寫在頂點上
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;',
      );
  };
  const look = skin! as MeshLambertMaterial;
  const resin = new MeshPhongMaterial({
    color: look.color,
    emissive: look.emissive,
    transparent: true,
    opacity: look.opacity,
    shininess: 70,
    specular: '#8fb4c4',
  });
  model.traverse((o) => o instanceof Mesh && o.geometry.dispose());

  return [mergeGeometries(solid), body].map((geometry, i) => {
    const mesh = new InstancedMesh(geometry, i ? resin : opaque, CHARM_SLOTS);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.name = i ? 'charm_skin' : 'charm_body';
    mesh.castShadow = i === 1; // 影子只用外皮投，三角形少一半
    mesh.frustumCulled = false; // 整架一起畫，位置一直在變，不用每格重算範圍
    return mesh;
  });
}

/** 金色帽扣、圓環、上面的小環和繩子（掛鉤在原點） */
function buildFittings(): BufferGeometry[] {
  const gold = new Color('#e8b23a');
  const shine = new Color('#4a3208');
  const cord = new Color('#e4574c');
  const none = new Color(0);
  const ring = 0.05;
  const cap = new CylinderGeometry(0.028, 0.062, 0.05, 14).translate(0, -CORD + 0.008, 0);
  const loop = new TorusGeometry(ring, 0.012, 6, 18).translate(0, -CORD + 0.03 + ring, 0);
  const string = new CylinderGeometry(0.012, 0.012, CORD - 0.03 - ring * 2, 6);
  string.translate(0, -(CORD - 0.03 - ring * 2) / 2, 0);
  const knot = new CylinderGeometry(0.024, 0.024, 0.035, 8);
  knot.translate(0, -(CORD - 0.03 - ring * 2) + 0.01, 0);
  return [
    paint(plain(cap), gold, shine),
    paint(plain(loop), gold, shine),
    paint(plain(string), cord, none),
    paint(plain(knot), cord, none),
  ];
}

/** 只留位置和法線、一律有索引，才能併在一起 */
function plain(src: BufferGeometry): BufferGeometry {
  const g = src.clone();
  for (const name of Object.keys(g.attributes))
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  return g;
}

function paint(g: BufferGeometry, color: Color, glow?: Color): BufferGeometry {
  const n = g.attributes['position'].count;
  const fill = (c: Color) => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    return new BufferAttribute(a, 3);
  };
  g.setAttribute('color', fill(color));
  if (glow) g.setAttribute('glow', fill(glow));
  return g;
}

/** 外皮最高的那一點：扣環鎖在這裡 */
function crown(g: BufferGeometry): Vector3 {
  const p = g.attributes['position'];
  let best = 0;
  for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(best)) best = i;
  return new Vector3().fromBufferAttribute(p, best);
}

// ---------------------------------------------------------------- 木架

/** 三根柱子、每排一根橫桿、12 塊牌子、小屋頂，顏色跟碼頭一樣；全部併成一個網格 */
function buildRack(): Mesh {
  const post = new Color('#8A5A3B');
  const wood = new Color('#B98E5E');
  const plates = ['#E3BE8C', '#DDB581', '#E9C89A'].map((c) => new Color(c));
  const metal = new Color('#3A3F4A');
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, c: Color) => parts.push(paint(plain(g), c));
  const width = COLS * PLATE + 0.3;
  const roof = TOP + 0.62;
  const foot = -1.6; // 靠海那頭的柱子插進水裡

  for (const x of [-width / 2, 0, width / 2]) {
    add(
      new CylinderGeometry(0.09, 0.11, roof - foot, 10).translate(x, (roof + foot) / 2, -0.06),
      post,
    );
  }
  for (let row = 0; row < ROWS; row++) {
    const y = TOP - row * ROW + 0.2;
    add(new BoxGeometry(width + 0.3, 0.09, 0.09).translate(0, y + 0.12, 0.03), wood);
    for (let col = 0; col < COLS; col++) {
      const x = plateX(col);
      add(new BoxGeometry(PLATE - 0.16, 0.3, 0.06).translate(x, y, 0.12), plates[(row + col) % 3]);
      for (let k = 0; k < PER_PLATE; k++) {
        const hx = x + (k - (PER_PLATE - 1) / 2) * GAP;
        add(new BoxGeometry(0.03, 0.03, 0.12).translate(hx, TOP - row * ROW + 0.01, 0.17), metal);
      }
    }
  }
  for (const s of [-1, 1]) {
    const slope = new BoxGeometry(width + 0.7, 0.07, 0.62);
    slope.rotateX(s * 0.55).translate(0, roof + 0.02, -0.06 + s * 0.25);
    add(slope, post);
  }
  const mesh = new Mesh(
    mergeGeometries(parts),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  );
  mesh.name = 'charm_rack_wood';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
