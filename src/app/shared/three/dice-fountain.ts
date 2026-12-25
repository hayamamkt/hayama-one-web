import {
  BackSide,
  BoxGeometry,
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
  MeshBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Quaternion,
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
const DROPS_PER_JET = 56;
const GRAVITY = 9.8;
/** 水柱落下去的圈：離塔中心多遠 */
const SPLASH_R = 3.7;

/** 丟到 20 開的大花：顏色飽和一點，才看得出跟平常不一樣 */
const BLOOM_COLORS = ['#FF4F8B', '#FFD21F', '#A66BFF', '#35C8FF', '#FF8A2B', '#FFFFFF'];
const FLOWER_COLORS = ['#FFFFFF', '#FFC8DD', '#FFE066', '#C9A8FF', '#FF9F6B', '#FF7BAC'];
const FLOWER_RING = { from: PLAZA_RADIUS + 0.35, to: PLAZA_RADIUS + 1.55, step: 0.62 };
/** 離路多近的花不種 */
const ROAD_ROOM = 2.4;
/** 階梯（在廣場北邊）的寬，兩邊多留一點 */
const STAIRS_HALF = 3.6;

/** 廣場往外接的走道（騎到定點下車走進來）：寬、離池邊多遠不能走 */
const PATH_HALF = 1.5;
const KEEP_OUT = WALL.outer + 0.5;

/** 許願的時間表（秒）：骰子飛進洞 → D20 狂轉 → 揭曉 */
const FLY_TIME = 0.9;
const SPIN_TIME = 2.0;
const GEYSERS = 160;

export interface PlazaArea {
  center: Vector3;
  radius: number;
  /** 池邊往外多遠不能走（水池和塔） */
  keepOut: number;
  /** 走道從廣場邊的哪裡出去、通到哪裡（腳踏車停的路邊）、寬的一半 */
  mouth: Vector3;
  stop: Vector3;
  halfWidth: number;
  /** 廣場鋪面的高度 */
  surfaceY: number;
}

const stone = (color: string, rough = 0.7) =>
  new MeshStandardMaterial({ color, roughness: rough, metalness: 0 });

/** 可以放進世界的一座噴水骰塔 */
export class DiceFountain {
  readonly root = new Group();
  private readonly drops: InstancedMesh;
  private readonly dropJets: {
    angle: number;
    r0: number;
    y0: number;
    flight: number;
    phase: number;
  }[] = [];
  private readonly ripples: Mesh[] = [];
  private readonly d20 = new Group();
  private readonly d20Material: MeshStandardMaterial;
  private readonly glowMaterials: { material: MeshStandardMaterial; day: number; night: number }[] =
    [];
  private readonly matrix = new Matrix4();
  private readonly dropQuat = new Quaternion();
  private readonly dropDir = new Vector3();
  private readonly dropUp = new Vector3(0, 1, 0);
  private readonly dropScale = new Vector3();
  private readonly dropPos = new Vector3();
  private readonly geysers: InstancedMesh;
  private readonly bloom: InstancedMesh;
  private readonly flowerSpots: { x: number; z: number }[] = [];
  private readonly thrown = new Mesh(
    new BoxGeometry(0.36, 0.36, 0.36),
    new MeshStandardMaterial({
      color: '#F7F4EE',
      emissive: new Color('#7B4DFF'),
      emissiveIntensity: 0.4,
      roughness: 0.4,
    }),
  );
  private spin = 0;
  private bloomK = 0;
  private bloomWant = 0;
  private bloomShown = -1;
  private now = 0;
  private last = 0;
  private wishFx: {
    t0: number;
    roll: number;
    from: Vector3;
    revealed: boolean;
    onReveal: () => void;
    seed: number;
  } | null = null;
  /** 走進廣場的地方（ride 才有）；沒有就是 null */
  area: PlazaArea | null = null;
  /** 骰子的紫：鑲邊、圓點。晚上微微發亮 */
  private readonly purple = this.glow('#7B4DFF', 0.04, 0.8);

  /** 蓋在 at（廣場中心，y 是地面）；roads 是附近的路（折線的點），花不種在路上 */
  private constructor(
    readonly at: Vector3,
    roads: readonly (readonly XZ[])[],
    approach: Vector3 | null,
  ) {
    this.root.name = 'thing_dice_fountain';
    this.root.position.copy(at);
    this.root.add(this.buildSlab(), this.buildBasin(), this.buildTower());
    this.drops = this.buildDrops();
    this.d20Material = this.buildD20();
    this.root.add(
      this.drops,
      this.d20,
      ...this.buildRipples(),
      this.buildFlowers(
        approach
          ? [
              ...roads,
              [
                [at.x, at.z],
                [approach.x, approach.z],
              ],
            ]
          : roads,
      ),
    );
    this.geysers = this.buildGeysers();
    this.bloom = this.buildBloom();
    this.thrown.visible = false;
    this.root.add(this.geysers, this.bloom, this.thrown);
    if (approach) this.root.add(this.buildPath(approach));
    this.root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow =
        ![this.drops, this.geysers, this.bloom].includes(obj as InstancedMesh) &&
        !this.ripples.includes(obj);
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
  static install(
    root: Object3D,
    plants: Object3D,
    roads: readonly (readonly XZ[])[],
    approach: Vector3 | null = null,
  ): DiceFountain | null {
    const plaza = root.getObjectByName('plaza');
    if (!plaza) return null;
    root.updateWorldMatrix(false, true);
    const at = plaza.getWorldPosition(new Vector3());
    hideOldStatue(plaza, at);
    clearPlants(plants, at, approach);
    const fountain = new DiceFountain(at, roads, approach);
    root.add(fountain.root);
    // 加進 root 之後座標要換成 root 的：root 在世界原點，不用換
    return fountain;
  }

  /** 白天晚上：晚上骰子和洞口會亮 */
  setNight(night: boolean): void {
    for (const g of this.glowMaterials) g.material.emissiveIntensity = night ? g.night : g.day;
  }

  /** 每一格：水柱、漣漪、飄著轉的 D20、許願的動畫。animate 是 false（減少動態）就停在好看的一格 */
  update(t: number, animate: boolean): void {
    const time = animate ? t : 1.3;
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    this.now += animate ? dt : 0;
    const fx = this.wishFx;
    const since = fx ? this.now - fx.t0 : 0;
    // 丟到 1：池子噎到，水柱先停一下
    const choke =
      !!fx &&
      fx.roll === 1 &&
      fx.revealed &&
      since > FLY_TIME + SPIN_TIME &&
      since < FLY_TIME + SPIN_TIME + 1.2;
    this.updateDrops(time, choke ? 0 : 1);
    this.ripples.forEach((ring, i) => {
      const k = (time * 0.45 + i / this.ripples.length) % 1;
      ring.scale.setScalar(0.55 + k * 0.45);
      (ring.material as MeshStandardMaterial).opacity = 0.55 * (1 - k);
    });
    // D20：輕輕上下飄、自己慢慢轉；許願時狂轉
    const frenzy = fx && since > FLY_TIME && since < FLY_TIME + SPIN_TIME;
    const settle = fx && since >= FLY_TIME + SPIN_TIME && since < FLY_TIME + SPIN_TIME + 1.5;
    const burst = frenzy ? 14 : settle ? 14 * (1 - (since - FLY_TIME - SPIN_TIME) / 1.5) : 0;
    this.spin += (0.6 + burst) * dt;
    this.d20.position.y = D20_FLOAT + Math.sin(time * 1.3) * 0.18 + (frenzy ? 0.35 : 0);
    this.d20.rotation.set(
      0.35 + Math.sin(time * 0.5) * 0.12 + (frenzy ? this.spin * 0.7 : 0),
      this.spin,
      0.2,
    );
    this.updateWish(since);
    this.updateBloom(time, dt);
  }

  // ---------------------------------------------------------------- 蓋

  /** 鋪面：一整片石板，邊緣一圈深色鑲邊，鑲邊上嵌 20 顆小圓點（D20 的 20） */
  private buildSlab(): Group {
    const g = new Group();
    const slab = new Mesh(
      new CylinderGeometry(PLAZA_RADIUS, PLAZA_RADIUS + 0.12, 0.3, 72),
      stone('#E3D3BC', 0.9),
    );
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
    const trim = new Mesh(
      new RingGeometry(inner + 0.12, outer - 0.12, 72).rotateX(-Math.PI / 2),
      this.purple,
    );
    trim.position.y = height + 0.105;
    const water = new Mesh(
      new RingGeometry(0.01, inner + 0.02, 72).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({
        color: '#5BC4E6',
        roughness: 0.12,
        transparent: true,
        opacity: 0.88,
      }),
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
            this.matrix.makeTranslation(
              Math.cos(a) * (tier.r * 0.95),
              y + tier.h * 0.45,
              Math.sin(a) * (tier.r * 0.95),
            ),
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
    const cap = new Mesh(
      new RingGeometry(HOLE_R, TIERS[2]!.r - 0.3, 48).rotateX(-Math.PI / 2),
      stone('#F7F4EE', 0.5),
    );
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
      new SphereGeometry(0.055, 6, 5),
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

  private updateDrops(t: number, on: number): void {
    this.dropJets.forEach((p, i) => {
      const k = (t / p.flight + p.phase) % 1; // 0 噴出、1 落水
      const s = k * p.flight;
      const vr = (SPLASH_R - p.r0) / p.flight;
      const vy = (WATER_Y - p.y0) / p.flight + 0.5 * GRAVITY * p.flight;
      const r = p.r0 + vr * s;
      const y = p.y0 + vy * s - 0.5 * GRAVITY * s * s;
      // 水珠順著飛行方向拉長，連起來才像一條水
      const vyNow = vy - GRAVITY * s;
      this.dropDir.set(Math.cos(p.angle) * vr, vyNow, Math.sin(p.angle) * vr);
      const speed = this.dropDir.length();
      this.dropDir.divideScalar(speed || 1);
      this.dropQuat.setFromUnitVectors(this.dropUp, this.dropDir);
      const stretch = 1 + speed * 0.5;
      this.dropScale.set(on, on * stretch, on);
      this.dropPos.set(Math.cos(p.angle) * r, y, Math.sin(p.angle) * r);
      this.matrix.compose(this.dropPos, this.dropQuat, this.dropScale);
      this.drops.setMatrixAt(i, this.matrix);
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }

  /** 水柱落水的地方，一圈圈散開的漣漪 */
  private buildRipples(): Mesh[] {
    for (let i = 0; i < 4; i++) {
      const ring = new Mesh(
        new RingGeometry(SPLASH_R - 0.12, SPLASH_R + 0.12, 64).rotateX(-Math.PI / 2),
        new MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.2,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      );
      ring.position.y = WATER_Y + 0.012;
      this.ripples.push(ring);
    }
    return this.ripples;
  }

  // ---------------------------------------------------------------- 走道

  /** 從廣場邊通到路邊（腳踏車停的地方）的石板走道；也記下可以走的範圍 */
  private buildPath(stop: Vector3): Group {
    const g = new Group();
    const dir = new Vector3(stop.x - this.at.x, 0, stop.z - this.at.z);
    const dist = dir.length();
    dir.normalize();
    const mouth = new Vector3(
      this.at.x + dir.x * (PLAZA_RADIUS - 0.2),
      this.at.y + 0.14,
      this.at.z + dir.z * (PLAZA_RADIUS - 0.2),
    );
    this.area = {
      center: this.at.clone(),
      radius: PLAZA_RADIUS,
      keepOut: KEEP_OUT,
      mouth,
      stop: stop.clone(),
      halfWidth: PATH_HALF,
      surfaceY: this.at.y + 0.14,
    };
    const start = new Vector3(mouth.x - this.at.x, 0, mouth.z - this.at.z); // 本地座標
    const length = dist - (PLAZA_RADIUS - 0.2);
    const rise = stop.y - (this.at.y + 0.14);
    const tilt = Math.atan2(rise, length);
    const yaw = Math.atan2(dir.x, dir.z);
    const slab = (width: number, offset: number, color: string, lift: number) => {
      const m = new Mesh(
        new BoxGeometry(width, 0.16, length / Math.cos(tilt) + 0.6),
        stone(color, 0.9),
      );
      const mid = length / 2;
      m.position.set(
        start.x + dir.x * mid + dir.z * offset,
        0.14 - 0.08 + lift + rise * 0.5 + 0,
        start.z + dir.z * mid - dir.x * offset,
      );
      m.rotation.order = 'YXZ';
      m.rotation.set(-tilt, yaw, 0);
      return m;
    };
    g.add(slab(PATH_HALF * 2, 0, '#E3D3BC', 0));
    g.add(slab(0.3, PATH_HALF, '#CC9068', 0.01), slab(0.3, -PATH_HALF, '#CC9068', 0.01));
    return g;
  }

  // ---------------------------------------------------------------- 許願

  /** 沖天的水柱和花瓣、吐回來的水：一排小圓球，照時間表飛 */
  private buildGeysers(): InstancedMesh {
    const mesh = new InstancedMesh(
      new SphereGeometry(0.13, 8, 6),
      new MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.2,
        emissive: new Color('#9ED8F0'),
        emissiveIntensity: 0.2,
      }),
      GEYSERS,
    );
    mesh.frustumCulled = false;
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(GEYSERS * 3).fill(1), 3);
    const hide = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < GEYSERS; i++) mesh.setMatrixAt(i, hide);
    return mesh;
  }

  /** 花圈上疊一層發光的大花：丟到 20 的那一天會開 */
  private buildBloom(): InstancedMesh {
    const count = Math.max(1, this.flowerSpots.length);
    const mesh = new InstancedMesh(
      new SphereGeometry(0.42, 10, 8),
      new MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false }),
      count,
    );
    mesh.frustumCulled = false;
    const hide = new Matrix4().makeScale(0, 0, 0);
    const color = new Color();
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, hide);
      // 顏色要在第一次畫之前就設好（材質編譯時才知道有沒有每個一色）
      mesh.setColorAt(i, color.set(BLOOM_COLORS[Math.floor(hash(i * 3) * BLOOM_COLORS.length)]!));
    }
    return mesh;
  }

  /** 許願的動畫還在演（鏡頭要抬頭看塔頂） */
  get busy(): boolean {
    return this.wishFx !== null;
  }

  /** 塔頂的世界座標：許願時鏡頭看的地方 */
  get topAt(): Vector3 {
    return new Vector3(this.at.x, this.at.y + TOP_Y + 1.5, this.at.z);
  }

  /** 這一天廣場閃閃發光（丟到 20 之後；存在瀏覽器，隔天就沒了） */
  setSparkle(on: boolean): void {
    this.bloomWant = on ? 1 : 0;
  }

  private updateBloom(time: number, dt: number): void {
    this.bloomK += (this.bloomWant - this.bloomK) * Math.min(1, dt * 2.5);
    if (Math.abs(this.bloomWant - this.bloomK) < 0.002) this.bloomK = this.bloomWant;
    // 花不受光影響、顏色飽和，還會閃：看起來像在發光
    (this.bloom.material as MeshBasicMaterial).color.setScalar(0.92 + Math.sin(time * 3) * 0.1);
    if (Math.abs(this.bloomShown - this.bloomK) < 0.001) return;
    this.bloomShown = this.bloomK;
    const m = new Matrix4();
    this.flowerSpots.forEach((p, i) => {
      const k = this.bloomK * (0.9 + hash(i * 17) * 0.6);
      this.bloom.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p.x, 0.42, p.z));
    });
    this.bloom.instanceMatrix.needsUpdate = true;
  }

  /**
   * 丟骰子：小骰子從 from（人站的地方）飛進塔頂的洞，D20 狂轉，然後揭曉（onReveal）並照點數出效果：
   * 點數越高水柱越高，20 水柱沖天、花瓣漫天、整圈花開，1 池子噎到再把骰子吐回來、噴人一身水。
   * 減少動態：不演，直接揭曉。
   */
  wish(roll: number, from: Vector3, animate: boolean, onReveal: () => void): void {
    this.wishFx = {
      t0: this.now,
      roll,
      from: from.clone(),
      revealed: false,
      onReveal,
      seed: Math.random() * 1000,
    };
    if (!animate) {
      this.wishFx.revealed = true;
      onReveal();
      if (roll === 20) this.setSparkle(true);
      this.wishFx = null;
      return;
    }
    const colors = this.geysers.instanceColor!;
    const color = new Color();
    for (let i = 0; i < GEYSERS; i++) {
      color.set(roll === 20 ? FLOWER_COLORS[i % FLOWER_COLORS.length]! : '#DDF6FF');
      color.toArray(colors.array as Float32Array, i * 3);
    }
    colors.needsUpdate = true;
  }

  private updateWish(since: number): void {
    const fx = this.wishFx;
    const hide = new Matrix4().makeScale(0, 0, 0);
    if (!fx) {
      this.thrown.visible = false;
      return;
    }
    const reveal = FLY_TIME + SPIN_TIME;
    const local = new Vector3(
      fx.from.x - this.at.x,
      fx.from.y - this.at.y + 1.4,
      fx.from.z - this.at.z,
    );
    const hole = new Vector3(0, TOP_Y + 0.1, 0);
    // 骰子：飛進洞；丟到 1 的時候，揭曉後停一下再從洞飛回人的身上
    const back = fx.roll === 1 && since > reveal + 1.2;
    const k = back ? (since - reveal - 1.2) / FLY_TIME : since / FLY_TIME;
    this.thrown.visible = k >= 0 && k <= 1;
    if (this.thrown.visible) {
      const a = back ? hole : local;
      const b = back ? local : hole;
      this.thrown.position.lerpVectors(a, b, k);
      this.thrown.position.y += Math.sin(k * Math.PI) * 3;
      this.thrown.rotation.set(k * 14, k * 9, 0);
    }
    if (!fx.revealed && since >= reveal) {
      fx.revealed = true;
      fx.onReveal();
      if (fx.roll === 20) this.setSparkle(true);
    }
    // 水柱、花瓣、吐出來的水
    const ft = since - reveal;
    const spit = fx.roll === 1;
    const high = fx.roll === 20;
    const h = high ? 15 : 1.5 + (fx.roll / 20) * 6;
    const aim = Math.atan2(local.z, local.x);
    const dist = Math.hypot(local.x, local.z);
    let alive = false;
    for (let i = 0; i < GEYSERS; i++) {
      const e = spit ? 1.2 + (i / GEYSERS) * 0.6 : (i / GEYSERS) * (high ? 3.5 : 1.8);
      const s = ft - e;
      const r1 = hash(fx.seed + i * 7);
      const r2 = hash(fx.seed + i * 13 + 1);
      let x = 0;
      let y = 0;
      let z = 0;
      let live = false;
      if (s >= 0 && fx.revealed) {
        if (spit) {
          const vy = 5.5 + r1 * 1.5;
          const flight = (2 * vy) / GRAVITY;
          const ang = aim + (r2 - 0.5) * 0.5;
          const rr = ((dist * (0.75 + r1 * 0.35)) / flight) * s;
          x = Math.cos(ang) * rr;
          z = Math.sin(ang) * rr;
          y = TOP_Y + vy * s - 0.5 * GRAVITY * s * s;
          live = y > 0.3 && s < flight + 0.3;
        } else {
          const vy = Math.sqrt(2 * GRAVITY * h) * (0.85 + r1 * 0.15);
          const ang = r2 * Math.PI * 2;
          const drift = (high ? 1.4 : 0.6) * r1 * s;
          x = Math.cos(ang) * drift;
          z = Math.sin(ang) * drift;
          y = TOP_Y + vy * s - 0.5 * GRAVITY * s * s;
          live = y > WATER_Y && s < 6;
        }
      }
      alive ||= live;
      this.matrix.makeScale(live ? 1 : 0, live ? 1 : 0, live ? 1 : 0).setPosition(x, y, z);
      this.geysers.setMatrixAt(i, live ? this.matrix : hide);
    }
    this.geysers.instanceMatrix.needsUpdate = true;
    if (fx.revealed && !alive && ft > (spit ? 4 : 3)) this.wishFx = null;
  }

  /** 廣場外圈的花：兩排，一叢是一團綠葉加幾朵小花；路口、階梯前面留空 */
  private buildFlowers(roads: readonly (readonly XZ[])[]): Group {
    const spots: { x: number; z: number; s: number; heads: number }[] = [];
    const { x: cx, z: cz } = this.at;
    for (
      let r = FLOWER_RING.from, row = 0;
      r <= FLOWER_RING.to;
      r += (FLOWER_RING.to - FLOWER_RING.from) / 2, row++
    ) {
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
    this.flowerSpots.push(...spots.map((p) => ({ x: p.x, z: p.z })));
    const leaves = new InstancedMesh(
      new SphereGeometry(0.28, 8, 6),
      stone('#5FA55A', 0.9),
      spots.length,
    );
    const heads = new InstancedMesh(
      new SphereGeometry(0.13, 8, 6),
      stone('#FFFFFF', 0.6),
      spots.length * 3,
    );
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
          m
            .makeScale(p.s, p.s, p.s)
            .setPosition(p.x + Math.cos(a) * d, 0.33 + h * 0.06 * p.s, p.z + Math.sin(a) * d),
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
function clearPlants(plants: Object3D, at: Vector3, approach: Vector3 | null): void {
  const m = new Matrix4();
  const p = new Vector3();
  const zero = new Matrix4().makeScale(0, 0, 0);
  // 走道：從廣場中心到路邊的線段兩側都清掉
  const ax = at.x;
  const az = at.z;
  const dx = approach ? approach.x - ax : 0;
  const dz = approach ? approach.z - az : 0;
  const len2 = dx * dx + dz * dz;
  const onPath = (x: number, z: number) => {
    if (!approach) return false;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    return Math.hypot(x - ax - dx * k, z - az - dz * k) < PATH_HALF + 0.9;
  };
  plants.updateWorldMatrix(false, true);
  plants.traverse((obj) => {
    if (!(obj instanceof InstancedMesh)) return;
    let changed = false;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      p.setFromMatrixPosition(m).applyMatrix4(obj.matrixWorld);
      if (Math.hypot(p.x - at.x, p.z - at.z) < PLAZA_RADIUS + 0.2 || onPath(p.x, p.z)) {
        obj.setMatrixAt(i, zero);
        changed = true;
      }
    }
    if (changed) obj.instanceMatrix.needsUpdate = true;
  });
}
