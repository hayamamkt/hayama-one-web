import {
  type BufferGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { fishbone, paint, weld } from './painted';
import type { Spot } from './nav-grid';

/**
 * 哥布林的麻布袋：把骨堆裝成一整包，扛到小舖旁邊放下（goblin.ts）。
 * 小舖旁邊固定那幾個位置（BoneSacks），放滿了就先收走最舊的一包，不會越堆越多。
 */

/** 飛多久、飛多高（公尺）；落地壓扁、收走時縮小各幾秒 */
const FLIGHT = 0.55;
const ARC = 0.7;
const SQUASH = 0.35;
const SHRINK = 0.45;

const [CLOTH, PATCH, ROPE] = ['#C9A06A', '#A9793F', '#6E4524'];

let shape: BufferGeometry | null = null;
let material: MeshLambertMaterial | null = null;

/** 一包骨頭：原點在底部中間，連露出來的骨頭大約 0.9 公尺高 */
export function boneSack(): Mesh {
  shape ??= sew();
  material ??= new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const sack = new Mesh(shape, material);
  sack.castShadow = sack.receiveShadow = true;
  return sack;
}

function sew(): BufferGeometry {
  const outline = [
    [0, 0],
    [0.27, 0.02],
    [0.36, 0.16],
    [0.35, 0.32],
    [0.25, 0.47],
    [0.12, 0.56],
    [0.21, 0.66],
    [0.15, 0.62],
  ].map(([r, y]) => new Vector2(r, y));
  return weld([
    paint(new LatheGeometry(outline, 11), CLOTH),
    paint(new TorusGeometry(0.13, 0.03, 5, 11).rotateX(Math.PI / 2).translate(0, 0.56, 0), ROPE),
    // 縫一塊補丁
    paint(new CylinderGeometry(0.1, 0.1, 0.02, 4).rotateX(1.4).translate(0.05, 0.25, 0.35), PATCH),
    // 袋口塞不下，露出幾根
    ...[-0.5, 0.15, 0.6].flatMap((lean, i) =>
      fishbone(0.42).map((g) =>
        g
          .rotateZ(lean)
          .rotateY(i * 1.3)
          .translate(-lean * 0.16, 0.7, (i - 1) * 0.06),
      ),
    ),
  ]);
}

interface Placed {
  sack: Mesh;
  /** 放在第幾個位置 */
  slot: number;
  /** 多大（裝得少就小一點） */
  size: number;
  /** 從哪裡丟過來的；本來就在那裡的是 null */
  from: Vector3 | null;
  /** 丟出來（或開始收走）幾秒了 */
  age: number;
  leaving: boolean;
}

/** 小舖旁邊放骨頭的地方：一開始就有上次送來的一包 */
export class BoneSacks {
  readonly root = new Group();
  private readonly spots: readonly Vector3[];
  /** 舊的在前面 */
  private placed: Placed[] = [];

  constructor(spots: readonly Spot[], height: (x: number, z: number) => number) {
    this.spots = spots.map(([x, z]) => new Vector3(x, height(x, z), z));
    this.root.name = 'thing_bone_sacks';
    this.put(0, 1, null);
  }

  /** 現在放著幾包 */
  get count(): number {
    return this.placed.filter((p) => !p.leaving).length;
  }

  /** 下一包放哪裡 */
  get next(): Vector3 {
    return this.spots[this.freeSlot()]!;
  }

  /** 又有一包要來了：沒位置就先收走最舊的 */
  makeRoom(): void {
    if (this.count < this.spots.length) return;
    const oldest = this.placed.find((p) => !p.leaving)!;
    [oldest.leaving, oldest.age] = [true, 0];
  }

  /** 從 from（世界座標）丟一包過來 */
  toss(from: Vector3, size: number): void {
    this.makeRoom();
    this.put(this.freeSlot(), size, from.clone());
  }

  /** 每一格；有一包剛落地就回傳 true */
  update(dt: number): boolean {
    let landed = false;
    this.placed = this.placed.filter((p) => {
      const was = p.age;
      p.age += dt;
      this.pose(p);
      landed ||= !!p.from && !p.leaving && was < FLIGHT && p.age >= FLIGHT;
      if (!p.leaving || p.age < SHRINK) return true;
      p.sack.removeFromParent();
      return false;
    });
    return landed;
  }

  private freeSlot(): number {
    const taken = new Set(this.placed.filter((p) => !p.leaving).map((p) => p.slot));
    const free = this.spots.findIndex((_, i) => !taken.has(i));
    return free < 0 ? this.placed.find((p) => !p.leaving)!.slot : free;
  }

  private put(slot: number, size: number, from: Vector3 | null): void {
    const placed = { sack: boneSack(), slot, size, from, age: 0, leaving: false };
    this.placed.push(placed);
    this.root.add(placed.sack);
    this.pose(placed);
  }

  private pose({ sack, slot, size, from, age, leaving }: Placed): void {
    const at = this.spots[slot]!;
    sack.position.copy(at);
    sack.rotation.set(0, slot * 2.1 + 0.4, 0);
    sack.scale.setScalar(size);
    if (leaving) sack.scale.setScalar(size * Math.max(0.01, 1 - age / SHRINK));
    else if (from && age < FLIGHT) {
      const k = age / FLIGHT;
      sack.position.lerpVectors(from, at, k);
      sack.position.y += ARC * 4 * k * (1 - k);
      sack.rotation.x = Math.sin(k * Math.PI) * 0.7;
    } else if (from) {
      const k = MathUtils.clamp(1 - (age - FLIGHT) / SQUASH, 0, 1);
      const squash = Math.sin(k * Math.PI * 2) * 0.16 * k;
      sack.scale.set(size * (1 - squash), size * (1 + squash), size * (1 - squash));
    }
  }
}
