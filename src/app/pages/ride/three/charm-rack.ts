import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { charmMaterial, type CharmModel, CHARMS, loadCharm, paint } from './charm-models';

/**
 * 碼頭邊的吊飾架（試做）：一座木架掛 12 塊牌子，每塊牌子底下掛 3 個吊飾，掛滿是 36 個。
 *
 * 六種怪物的吊飾模型見 charm-models.ts。每種用 GPU instancing 一次畫完，掛再多個繪製次數也不變。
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

/** 相鄰吊飾、相鄰牌子、相鄰兩排隔多遠；最上面一排的掛鉤多高 */
const GAP = 0.72;
const PLATE = PER_PLATE * GAP + 0.1;
const ROW = 1.02;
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

/** 一種吊飾和它的網格 */
interface Kind {
  model: CharmModel;
  meshes: InstancedMesh[];
}

interface Charm {
  kind: Kind;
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

  private constructor(private readonly kinds: Kind[]) {
    this.root.name = 'charm_rack';
    this.root.position.copy(AT);
    this.root.rotation.y = FACING;
    this.root.add(buildRack(), ...kinds.flatMap((k) => k.meshes));
    hooks().forEach((hook, i) => {
      // 一種接一種掛，每排錯開，同一種才不會上下對齊
      const kind = kinds[(i + 2 * Math.floor(i / (COLS * PER_PLATE))) % kinds.length];
      this.charms.push({
        kind,
        hook,
        tilt: 0,
        roll: 0,
        vTilt: 0,
        vRoll: 0,
        pull: PULL * MathUtils.lerp(0.85, 1.15, Math.random()),
        phase: Math.random() * Math.PI * 2,
        age: Infinity,
      });
    });
    this.show(0);
  }

  static async load(): Promise<CharmRack> {
    const models = await Promise.all(
      CHARMS.map((spec) =>
        loadCharm(spec).catch(
          (err: unknown) => (console.warn(`${spec.name}的吊飾沒來`, err), null),
        ),
      ),
    );
    const material = charmMaterial();
    const kinds = models
      .filter((m) => !!m)
      .map((model) => {
        const meshes = [hangers(model.solid, material, `charm_${model.spec.id}`)];
        if (model.skin) {
          const { geometry, material: resin } = model.skin;
          meshes.push(hangers(geometry, resin, `charm_${model.spec.id}_skin`));
        }
        return { model, meshes };
      });
    return new CharmRack(kinds);
  }

  /** 掛著幾個 */
  get hung(): number {
    return this.count;
  }

  /** 暫時的：正式版由吊飾架那邊交過來 */
  setPlates(plates: readonly { charms: readonly string[] }[]): void {
    this.show(plates.reduce((n, p) => n + p.charms.length, 0));
  }

  /** 掛 n 個，立刻出現 */
  show(n: number): void {
    this.count = MathUtils.clamp(n, 0, CHARM_SLOTS);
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

  /** 第 i 個吊飾是誰 */
  nameOf(i: number): string {
    return this.charms[i].kind.model.spec.name;
  }

  /** 近看第 i 個：鏡頭放哪、看哪裡 */
  closeUp(i: number, pos: Vector3, look: Vector3): void {
    const { hook, kind } = this.charms[i];
    look.set(hook.x, hook.y - kind.model.middle + 0.05, hook.z);
    pos.set(look.x + Math.sin(TURN) * 1.7, look.y + 0.1, look.z + Math.cos(TURN) * 1.7);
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
    for (const { meshes } of this.kinds) for (const m of meshes) m.count = 0;
    for (let i = 0; i < this.count; i++) {
      const c = this.charms[i];
      SWING.setFromEuler(EULER.set(c.tilt, 0, c.roll));
      SWING.multiply(FACE);
      const k = c.age < POP ? MathUtils.lerp(0.3, 1, easeOutBack(c.age / POP)) : 1;
      MATRIX.compose(c.hook, SWING, SCALE.setScalar(k));
      for (const m of c.kind.meshes) m.setMatrixAt(m.count++, MATRIX);
    }
    for (const { meshes } of this.kinds)
      for (const m of meshes) {
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
      }
  }
}

/** 同一種吊飾，最多掛滿整架 */
function hangers(geometry: BufferGeometry, material: Material, name: string): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, CHARM_SLOTS);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.frustumCulled = false; // 整架一起畫，位置一直在變，不用每格重算範圍
  return mesh;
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

// ---------------------------------------------------------------- 木架

/** 三根柱子、每排一根橫桿、12 塊牌子、小屋頂，顏色跟碼頭一樣；全部併成一個網格 */
function buildRack(): Mesh {
  const post = new Color('#8A5A3B');
  const wood = new Color('#B98E5E');
  const plates = ['#E3BE8C', '#DDB581', '#E9C89A'].map((c) => new Color(c));
  const metal = new Color('#3A3F4A');
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, c: Color) => parts.push(paint(g, c));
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
