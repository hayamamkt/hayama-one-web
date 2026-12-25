import {
  BackSide,
  Box3,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { XZ } from './geometry';

/**
 * 骰子廣場的「噴水骰塔」：中間一座圓形的骰塔，底下是噴水池，塔頂有個洞（之後丟骰子許願用），洞上面飄著一顆會轉的 D20；
 * 廣場比原本大，外圈種了一圈花。
 *
 * 島的模型（Blender 蓋的）裡還有舊的骰子雕像：載入時把它藏起來、清掉廣場範圍內的草花，再把塔蓋上去。
 * 首頁的島和騎車頁共用。尺寸是「蓋島時放大 K 倍」之後的公尺。
 */

/** 廣場鋪到多大（半徑）；新蓋島的腳本（build_island.py 的 OLD_PLAZA_R × K）也是這個數字 */
export const PLAZA_RADIUS = 9.6;
/** 舊雕像的範圍：半徑在這之內、又蓋在廣場中心的零件是雕像（長椅、階梯都比這大或不在中心） */
const OLD_STATUE_R = 3;

const WALL = { outer: 4.7, inner: 4.2, height: 0.95 };
/** 水面高度（離地） */
const WATER_Y = 0.66;
/** 塔的三層：半徑、高度 */
const TIERS: readonly { r: number; h: number; color: string }[] = [
  { r: 2.5, h: 1.5, color: '#F7F4EE' },
  { r: 1.8, h: 1.9, color: '#E7DCCB' },
  { r: 1.3, h: 2.7, color: '#F7F4EE' },
];
const HOLE_R = 0.62;
/** 塔頂的洞離地多高 */
const TOP_Y = 0.2 + TIERS.reduce((sum, t) => sum + t.h, 0);
const D20_R = 1.1;
const D20_FLOAT = TOP_Y + 1.7 + D20_R;

/** 水柱：從哪一層的邊邊噴、噴幾條、飛多久（秒） */
const JETS = [
  { tier: 0, count: 12, flight: 0.9, spin: 0 },
  { tier: 1, count: 8, flight: 1.1, spin: Math.PI / 8 },
] as const;
const DROPS_PER_JET = 16;
const GRAVITY = 9.8;
/** 水柱落下去的圈：離塔中心多遠 */
const SPLASH_R = 3.7;

const FLOWER_COLORS = ['#FFFFFF', '#FFC8DD', '#FFE066', '#C9A8FF', '#FF9F6B', '#FF7BAC'];
const FLOWER_RING = { from: PLAZA_RADIUS + 0.35, to: PLAZA_RADIUS + 1.55, step: 0.62 };
/** 離路多近的花不種 */
const ROAD_ROOM = 2.4;
/** 階梯（在廣場北邊）的寬，兩邊多留一點 */
const STAIRS_HALF = 3.6;

const stone = (color: string, rough = 0.7) =>
  new MeshStandardMaterial({ color, roughness: rough, metalness: 0 });

/** 可以放進世界的一座噴水骰塔 */
export class DiceFountain {
  readonly root = new Group();
  private readonly drops: InstancedMesh;
  private readonly dropJets: { angle: number; r0: number; y0: number; flight: number; phase: number }[] = [];
  private readonly ripples: Mesh[] = [];
  private readonly d20 = new Group();
  private readonly d20Material: MeshStandardMaterial;
  private readonly glowMaterials: { material: MeshStandardMaterial; day: number; night: number }[] = [];
  private readonly matrix = new Matrix4();
  /** 骰子的紫：鑲邊、圓點。晚上微微發亮 */
  private readonly purple = this.glow('#7B4DFF', 0.04, 0.8);

  /** 蓋在 at（廣場中心，y 是地面）；roads 是附近的路（折線的點），花不種在路上 */
  private constructor(
    readonly at: Vector3,
    roads: readonly (readonly XZ[])[],
  ) {
    this.root.name = 'thing_dice_fountain';
    this.root.position.copy(at);
    this.root.add(this.buildSlab(), this.buildBasin(), this.buildTower());
    this.drops = this.buildDrops();
    this.d20Material = this.buildD20();
    this.root.add(this.drops, this.d20, ...this.buildRipples(), this.buildFlowers(roads));
    this.root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = obj !== this.drops && !this.ripples.includes(obj);
      obj.receiveShadow = true;
    });
    this.update(0, false);
  }

  /**
   * 島載好之後呼叫：找到廣場（`plaza`），沒有就是 null（別座島）。
   * @param root 島的模型（地形、建築）
   * @param plants 樹和花（GPU instancing）
   * @param roads 附近的路（每條是 [x, z] 的折線）
   */
  static install(root: Object3D, plants: Object3D, roads: readonly (readonly XZ[])[]): DiceFountain | null {
    const plaza = root.getObjectByName('plaza');
    if (!plaza) return null;
    root.updateWorldMatrix(false, true);
    const at = plaza.getWorldPosition(new Vector3());
    hideOldStatue(plaza, at);
    clearPlants(plants, at);
    const fountain = new DiceFountain(at, roads);
    root.add(fountain.root);
    // 加進 root 之後座標要換成 root 的：root 在世界原點，不用換
    return fountain;
  }

  /** 白天晚上：晚上骰子和洞口會亮 */
  setNight(night: boolean): void {
    for (const g of this.glowMaterials) g.material.emissiveIntensity = night ? g.night : g.day;
  }

  /** 每一格：水柱、漣漪、飄著轉的 D20。animate 是 false（減少動態）就停在好看的一格 */
  update(t: number, animate: boolean): void {
    const time = animate ? t : 1.3;
    this.updateDrops(time);
    this.ripples.forEach((ring, i) => {
      const k = (time * 0.45 + i / this.ripples.length) % 1;
      ring.scale.setScalar(0.55 + k * 0.45);
      (ring.material as MeshStandardMaterial).opacity = 0.55 * (1 - k);
    });
    // D20：輕輕上下飄、自己慢慢轉；轉軸稍微歪一點才像骰子在飄
    this.d20.position.y = D20_FLOAT + Math.sin(time * 1.3) * 0.18;
    this.d20.rotation.set(0.35 + Math.sin(time * 0.5) * 0.12, time * 0.6, 0.2);
  }

  // ---------------------------------------------------------------- 蓋

  /** 鋪面：一整片石板，邊緣一圈深色鑲邊，鑲邊上嵌 20 顆小圓點（D20 的 20） */
  private buildSlab(): Group {
    const g = new Group();
    const slab = new Mesh(new CylinderGeometry(PLAZA_RADIUS, PLAZA_RADIUS + 0.12, 0.3, 72), stone('#E3D3BC', 0.9));
    slab.position.y = -0.03;
    const inlay = new Mesh(
      new RingGeometry(PLAZA_RADIUS - 1.3, PLAZA_RADIUS - 0.8, 72).rotateX(-Math.PI / 2),
      stone('#CC9068', 0.9),
    );
    inlay.position.y = 0.13;
    const inner = new Mesh(
      new RingGeometry(WALL.outer + 0.5, WALL.outer + 0.7, 72).rotateX(-Math.PI / 2),
      stone('#CC9068', 0.9),
    );
    inner.position.y = 0.13;
    const pips = new InstancedMesh(new CylinderGeometry(0.2, 0.2, 0.05, 14), this.purple, 20);
    const mid = PLAZA_RADIUS - 1.05;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pips.setMatrixAt(i, this.matrix.makeTranslation(Math.cos(a) * mid, 0.14, Math.sin(a) * mid));
    }
    g.add(slab, inlay, inner, pips);
    return g;
  }

  /** 水池：白色的圓牆、裡面一層水，牆頂鑲一圈紫色 */
  private buildBasin(): Group {
    const g = new Group();
    const { outer, inner, height } = WALL;
    const profile = [
      new Vector2(inner, 0.1),
      new Vector2(outer, 0.1),
      new Vector2(outer, height),
      new Vector2(outer - 0.08, height + 0.1),
      new Vector2(inner + 0.08, height + 0.1),
      new Vector2(inner, height),
    ];
    const wall = new Mesh(new LatheGeometry(profile, 72), stone('#F7F4EE', 0.55));
    const trim = new Mesh(new RingGeometry(inner + 0.12, outer - 0.12, 72).rotateX(-Math.PI / 2), this.purple);
    trim.position.y = height + 0.105;
    const water = new Mesh(
      new RingGeometry(0.01, inner + 0.02, 72).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#5BC4E6', roughness: 0.12, transparent: true, opacity: 0.88 }),
    );
    water.position.y = WATER_Y;
    const bed = new Mesh(new CylinderGeometry(inner, inner, 0.1, 72), stone('#9FD9EC', 0.8));
    bed.position.y = 0.2;
    g.add(wall, trim, water, bed);
    return g;
  }

  /** 塔：三層往上縮的圓台，頂上是一圈圓框、中間有個洞，洞口鑲一圈會發光的紫邊 */
  private buildTower(): Group {
    const g = new Group();
    let y = 0.2;
    for (const [i, tier] of TIERS.entries()) {
      // 最上層不封頂：頂上要露出洞
      const body = new Mesh(
        new CylinderGeometry(tier.r * 0.96, tier.r, tier.h, 48, 1, i === TIERS.length - 1),
        stone(tier.color, 0.5),
      );
      body.position.y = y + tier.h / 2;
      const last = i === TIERS.length - 1;
      const lipRing = [
        new Vector2(tier.r - (last ? 0.3 : 0.45), 0),
        new Vector2(tier.r + 0.1, 0),
        new Vector2(tier.r + 0.1, 0.17),
        new Vector2(tier.r - (last ? 0.3 : 0.45), 0.17),
      ];
      const lip = new Mesh(new LatheGeometry(lipRing, 48), this.purple);
      lip.position.y = y + tier.h - 0.16;
      g.add(body, lip);
      if (i === TIERS.length - 1) {
        // 最上層：骰子的點（一圈小圓點）
        const dots = new InstancedMesh(new SphereGeometry(0.13, 10, 8), this.purple, 10);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          dots.setMatrixAt(
            k,
            this.matrix.makeTranslation(Math.cos(a) * (tier.r * 0.95), y + tier.h * 0.45, Math.sin(a) * (tier.r * 0.95)),
          );
        }
        g.add(dots);
      }
      y += tier.h;
    }
    // 塔頂：洞（往下挖一截的黑筒子）和洞口一圈發光的環
    const top = TOP_Y;
    const shaft = new Mesh(
      new CylinderGeometry(HOLE_R, HOLE_R, 0.9, 32, 1, true),
      new MeshStandardMaterial({ color: '#17102B', roughness: 1, side: BackSide }),
    );
    shaft.position.y = top - 0.44;
    const floor = new Mesh(
      new RingGeometry(0.001, HOLE_R, 32).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#05030D', roughness: 1 }),
    );
    floor.position.y = top - 0.88;
    const cap = new Mesh(new RingGeometry(HOLE_R, TIERS[2]!.r - 0.3, 48).rotateX(-Math.PI / 2), stone('#F7F4EE', 0.5));
    cap.position.y = top + 0.004;
    const glow = this.glow('#9A7BFF', 0.35, 1.6);
    const rim = new Mesh(new RingGeometry(HOLE_R, HOLE_R + 0.2, 48).rotateX(-Math.PI / 2), glow);
    rim.position.y = top + 0.012;
    rim.renderOrder = 1;
    g.add(shaft, floor, cap, rim);
    return g;
  }

  /** 會發光的材質：白天微亮、晚上很亮 */
  private glow(color: string, day: number, night: number): MeshStandardMaterial {
    const material = new MeshStandardMaterial({
      color,
      emissive: new Color(color),
      emissiveIntensity: day,
      roughness: 0.4,
      side: DoubleSide,
    });
    this.glowMaterials.push({ material, day, night });
    return material;
  }

  /** 飄在塔頂的 D20：二十面體、邊緣描白線，像放大的骰子 */
  private buildD20(): MeshStandardMaterial {
    const material = this.glow('#8A63FF', 0.28, 0.9);
    material.flatShading = true;
    material.roughness = 0.3;
    const geometry = new IcosahedronGeometry(D20_R, 0);
    const body = new Mesh(geometry, material);
    const edges = new LineSegments(
      new EdgesGeometry(geometry),
      new LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9 }),
    );
    this.d20.add(body, edges);
    this.d20.position.y = D20_FLOAT;
    return material;
  }

  /** 水柱的水珠：每條水柱一串小圓球，照拋物線飛出去、落進水池 */
  private buildDrops(): InstancedMesh {
    const total = JETS.reduce((n, j) => n + j.count * DROPS_PER_JET, 0);
    const mesh = new InstancedMesh(
      new SphereGeometry(0.075, 8, 6),
      new MeshStandardMaterial({
        color: '#DDF6FF',
        emissive: new Color('#9ED8F0'),
        emissiveIntensity: 0.25,
        roughness: 0.15,
        transparent: true,
        opacity: 0.85,
      }),
      total,
    );
    mesh.frustumCulled = false;
    let top = 0.2;
    TIERS.forEach((tier, i) => {
      top += tier.h;
      const jet = JETS.find((j) => j.tier === i);
      if (!jet) return;
      for (let k = 0; k < jet.count; k++) {
        for (let d = 0; d < DROPS_PER_JET; d++) {
          this.dropJets.push({
            angle: (k / jet.count) * Math.PI * 2 + jet.spin,
            r0: tier.r - 0.1,
            y0: top + 0.05,
            flight: jet.flight,
            phase: d / DROPS_PER_JET,
          });
        }
      }
    });
    return mesh;
  }

  private updateDrops(t: number): void {
    this.dropJets.forEach((p, i) => {
      const k = (t / p.flight + p.phase) % 1; // 0 噴出、1 落水
      const s = k * p.flight;
      const vr = (SPLASH_R - p.r0) / p.flight;
      const vy = (WATER_Y - p.y0) / p.flight + 0.5 * GRAVITY * p.flight;
      const r = p.r0 + vr * s;
      const y = p.y0 + vy * s - 0.5 * GRAVITY * s * s;
      this.matrix.makeTranslation(Math.cos(p.angle) * r, y, Math.sin(p.angle) * r);
      this.drops.setMatrixAt(i, this.matrix);
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }

  /** 水柱落水的地方，一圈圈散開的漣漪 */
  private buildRipples(): Mesh[] {
    for (let i = 0; i < 4; i++) {
      const ring = new Mesh(
        new RingGeometry(SPLASH_R - 0.12, SPLASH_R + 0.12, 64).rotateX(-Math.PI / 2),
        new MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.2, transparent: true, opacity: 0.5, depthWrite: false }),
      );
      ring.position.y = WATER_Y + 0.012;
      this.ripples.push(ring);
    }
    return this.ripples;
  }

  /** 廣場外圈的花：兩排，一叢是一團綠葉加幾朵小花；路口、階梯前面留空 */
  private buildFlowers(roads: readonly (readonly XZ[])[]): Group {
    const spots: { x: number; z: number; s: number; heads: number }[] = [];
    const { x: cx, z: cz } = this.at;
    for (let r = FLOWER_RING.from, row = 0; r <= FLOWER_RING.to; r += (FLOWER_RING.to - FLOWER_RING.from) / 2, row++) {
      const n = Math.floor((Math.PI * 2 * r) / FLOWER_RING.step);
      for (let i = 0; i < n; i++) {
        const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
        const jitter = hash(i * 7 + row * 131);
        const x = cx + Math.cos(a) * (r + (jitter - 0.5) * 0.3);
        const z = cz + Math.sin(a) * (r + (jitter - 0.5) * 0.3);
        if (nearRoad(x, z, roads) || (z < cz && Math.abs(x - cx) < STAIRS_HALF)) continue;
        spots.push({ x: x - cx, z: z - cz, s: 0.8 + hash(i * 3 + row) * 0.6, heads: 3 });
      }
    }
    const leaves = new InstancedMesh(new SphereGeometry(0.28, 8, 6), stone('#5FA55A', 0.9), spots.length);
    const heads = new InstancedMesh(new SphereGeometry(0.13, 8, 6), stone('#FFFFFF', 0.6), spots.length * 3);
    const color = new Color();
    const m = new Matrix4();
    const colors = new Float32Array(spots.length * 9);
    spots.forEach((p, i) => {
      leaves.setMatrixAt(i, m.makeScale(p.s, p.s * 0.7, p.s).setPosition(p.x, 0.18, p.z));
      const base = Math.floor(hash(i * 11) * FLOWER_COLORS.length);
      for (let h = 0; h < 3; h++) {
        const a = hash(i * 5 + h) * Math.PI * 2;
        const d = 0.12 * p.s;
        heads.setMatrixAt(
          i * 3 + h,
          m.makeScale(p.s, p.s, p.s).setPosition(p.x + Math.cos(a) * d, 0.33 + h * 0.06 * p.s, p.z + Math.sin(a) * d),
        );
        color.set(FLOWER_COLORS[(base + (h === 2 ? 1 : 0)) % FLOWER_COLORS.length]!);
        color.toArray(colors, (i * 3 + h) * 3);
      }
    });
    heads.instanceColor = new InstancedBufferAttribute(colors, 3);
    const g = new Group();
    g.add(leaves, heads);
    return g;
  }
}

/** 0～1 的偽亂數（同一個數字永遠同一個結果，花每次載入都長在同樣的地方） */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function nearRoad(x: number, z: number, roads: readonly (readonly XZ[])[]): boolean {
  for (const line of roads) {
    for (let i = 0; i < line.length; i++) {
      const [ax, az] = line[i]!;
      const [bx, bz] = line[Math.min(i + 1, line.length - 1)]!;
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = dx * dx + dz * dz;
      const k = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      if (Math.hypot(x - (ax + dx * k), z - (az + dz * k)) < ROAD_ROOM) return true;
    }
  }
  return false;
}

/** 舊雕像（廣場中心的圓台和骰子）藏起來：用位置和大小認，不靠材質名字 */
function hideOldStatue(plaza: Object3D, at: Vector3): void {
  const box = new Box3();
  plaza.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    box.setFromObject(obj);
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    if (half <= OLD_STATUE_R && Math.hypot(cx - at.x, cz - at.z) < 1) obj.visible = false;
  });
}

/** 廣場範圍內的草、花、樹（InstancedMesh 的每一個）縮成 0：鋪面蓋住的地方不要穿出來 */
function clearPlants(plants: Object3D, at: Vector3): void {
  const m = new Matrix4();
  const p = new Vector3();
  const zero = new Matrix4().makeScale(0, 0, 0);
  plants.updateWorldMatrix(false, true);
  plants.traverse((obj) => {
    if (!(obj instanceof InstancedMesh)) return;
    let changed = false;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      p.setFromMatrixPosition(m).applyMatrix4(obj.matrixWorld);
      if (Math.hypot(p.x - at.x, p.z - at.z) < PLAZA_RADIUS + 0.2) {
        obj.setMatrixAt(i, zero);
        changed = true;
      }
    }
    if (changed) obj.instanceMatrix.needsUpdate = true;
  });
}
