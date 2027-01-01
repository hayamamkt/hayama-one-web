import { InstancedMesh, Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import { TriGrid } from '../../pages/ride/three/tri-grid';
import { ROCK } from './island-skin';

/**
 * 怪物（石頭怪、噗溜）可以待的地方：平坦、乾的、旁邊沒有東西擋著。
 * 站得下才算數，腳下的高度一律量看得到的那片地形，不借用旁邊東西的高度（石頭半埋在坡上，借來就會浮空）。
 */
/** 候選地點附近留多大（公尺） */
const AROUND = 9;
/** 腳下內外兩圈，各量幾個點 */
const RING = 16;
/** 一圈裡最高和最低最多差多少（公尺），再多就算斜坡 */
const FLAT = 0.2;
/** 至少比海面高多少才不會泡水 */
const DRY = 0.35;
/** 身體的高度範圍：從地面往下一點（路面、河面貼著地）到頭頂 */
const BELOW = 0.1;
const ABOVE = 1.6;
/** 走路時每隔多遠檢查一次 */
const STRIDE = 0.4;

interface Post {
  x: number;
  z: number;
  r: number;
}

export class Footing {
  private readonly things: TriGrid;
  /** 樹幹、灌木、石頭：當成圓柱 */
  private readonly posts: Post[] = [];

  /**
   * root 是地形和建築，plants 是樹和石頭，ground 是分好格子的地形。
   * keep 只留某些地方（見 around），其他地方一律當作不能去
   */
  constructor(
    root: Object3D,
    plants: Object3D,
    private readonly ground: TriGrid,
    keep?: Keep,
  ) {
    this.things = new TriGrid(keep);
    eachMesh(root, (mesh, land) => !land && this.things.add(mesh));
    eachPlant(plants, /(Bark|Trunk|Bush_Leaves)$|^r_/, (at, size, name) => {
      this.posts.push({ x: at.x, z: at.z, r: name.startsWith('usn_') ? 0.7 : reach(size) * 0.8 });
    });
  }

  /** 只看這幾個地點附近：不用把整座島分格子 */
  static around(root: Object3D, plants: Object3D, points: readonly Vector3[]): Footing {
    const keep = nearby(points);
    const ground = new TriGrid(keep);
    eachMesh(root, (mesh, land) => land && ground.add(mesh));
    return new Footing(root, plants, ground, keep);
  }

  /** 後來才擺上去的東西（碼頭的小舖、出租腳踏車）：這幾個圓裡面不能站 */
  block(circles: readonly Post[]): this {
    this.posts.push(...circles);
    return this;
  }

  heightAt(x: number, z: number): number {
    return this.ground.heightAt(x, z);
  }

  /** 半徑 r 的石頭蹲在這裡，地面最低的那一點；蹲不下（太斜、泡水、卡到東西）是 null */
  seat(x: number, z: number, r: number, flat = FLAT): number | null {
    let low = this.heightAt(x, z);
    let high = low;
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      for (const d of [r / 2, r]) {
        const y = this.heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
    if (low < DRY || high - low > flat) return null;
    if (this.posts.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r)) return null;
    return this.things.near(x, z, low - BELOW, high + ABOVE, r) ? null : low;
  }

  /** 從 a 直直走到 b，一路上都站得下嗎 */
  clear(a: Vector3, b: Vector3, r: number, flat = FLAT): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STRIDE);
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      if (this.seat(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, r, flat) === null) return false;
    }
    return true;
  }
}

export interface Rock {
  at: Vector3;
  r: number;
}

/** 海邊真的石頭（植物檔裡兩種灰色的，GPU instancing）：中心和半徑。島上沒有這種石頭就是空的 */
export function realRocks(plants: Object3D): Rock[] {
  const out: Rock[] = [];
  eachPlant(plants, ROCK, (at, size) => out.push({ at, r: reach(size) }));
  return out;
}

type Keep = (x0: number, x1: number, z0: number, z1: number) => boolean;

/** 這塊範圍碰不碰得到任何一個地點附近 */
function nearby(points: readonly Vector3[]): Keep {
  const cell = (v: number) => Math.floor(v / AROUND);
  const cells = new Set<string>();
  for (const { x, z } of points)
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1]) cells.add(`${cell(x) + i},${cell(z) + j}`);
  return (x0, x1, z0, z1) => {
    for (let i = cell(x0); i <= cell(x1); i++)
      for (let j = cell(z0); j <= cell(z1); j++) if (cells.has(`${i},${j}`)) return true;
    return false;
  };
}

/** 島上每個看得到的網格；land 是地形（匯出後常被改名，材質名還叫 terrain） */
function eachMesh(root: Object3D, visit: (mesh: Mesh, land: boolean) => void): void {
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh || !o.visible) return;
    visit(o, o.name === 'terrain' || (o.material as { name?: string }).name === 'terrain');
  });
}

const reach = (size: Vector3): number => Math.max(size.x, size.z) / 2;

/** 材質名字符合 name 的每一株（每一顆）：根部的位置、大小；清掉的（縮成 0）跳過 */
function eachPlant(
  plants: Object3D,
  name: RegExp,
  visit: (at: Vector3, size: Vector3, name: string) => void,
): void {
  const m = new Matrix4();
  plants.updateWorldMatrix(true, true);
  plants.traverse((o) => {
    if (!(o instanceof InstancedMesh)) return;
    const material = (o.material as { name: string }).name;
    if (!name.test(material)) return;
    o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox!;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      m.premultiply(o.matrixWorld);
      const size = box.clone().applyMatrix4(m).getSize(new Vector3());
      if (size.y > 0.01) visit(new Vector3().setFromMatrixPosition(m), size, material);
    }
  });
}
