import {
  ConeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
} from 'three';

/**
 * 河裡的魚：沿著河來回游。河的路徑由 Blender 算好寫進 <島>.json 的 fish：
 * 每個點是 [x, 水面高度, z, 水道半寬]，只含魚游得到的那一段（河口和山腰的瀑布不含）。
 *
 * - 小魚（fish）一群十幾隻，各自挑一條水道、速度和顏色，游到盡頭就掉頭
 * - 錦鯉（koi）只有一隻，比較大，金橘色帶白斑，游得慢
 * 魚都是程式用幾顆球和圓錐拼的（身體、尾巴、背鰭、眼睛），尾巴會左右擺；沒有貼圖、沒有骨架，十幾隻加起來也沒什麼成本。
 * 拍照時每隻魚是一個「東西」（id 是 fish 或 koi），評語跟著講。
 */
export type FishRiver = [number, number, number, number][];

export type FishId = 'fish' | 'koi';

interface Swimmer {
  root: Group;
  tail: Group;
  id: FishId;
  s: number;
  dir: 1 | -1;
  speed: number;
  lane: number;
  laneAt: number;
  yaw: number;
  phase: number;
  /** 身體厚度的一半（水面下多深才不會露出水面） */
  thick: number;
}

const SMALL = ['#F29E4C', '#8DB6DD', '#E8D9A8', '#7FB98B', '#E27D7D', '#B7A4D6'];

export class RiverFish {
  readonly roots: Group[] = [];
  private readonly swimmers: Swimmer[] = [];
  private readonly at: number[] = [0];
  private t = 0;

  constructor(
    private readonly path: FishRiver,
    private readonly still = false,
  ) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      this.at.push(this.at[i - 1]! + Math.hypot(b[0] - a[0], b[2] - a[2]));
    }
    const total = this.at[this.at.length - 1]!;
    if (path.length < 4 || total < 10) return;
    const rand = rng(20261229);
    const count = Math.max(6, Math.min(16, Math.round(total / 8)));
    const shared = new Map<string, MeshStandardMaterial>();
    for (let k = 0; k < count; k++) {
      const koi = k === Math.floor(count / 2);
      const length = koi ? 2.0 : 0.85 + rand() * 0.5;
      const color = koi ? '#F2A33A' : SMALL[k % SMALL.length]!;
      const fish = buildFish(length, color, koi, shared);
      const swimmer: Swimmer = {
        root: fish.root,
        tail: fish.tail,
        id: koi ? 'koi' : 'fish',
        s: total * (0.06 + 0.88 * ((k + rand() * 0.6) / count)),
        dir: rand() < 0.5 ? 1 : -1,
        speed: koi ? 0.45 : 0.6 + rand() * 0.7,
        lane: rand() * 2 - 1,
        laneAt: rand() * 2 - 1,
        yaw: 0,
        phase: rand() * 6.28,
        thick: fish.thick,
      };
      this.swimmers.push(swimmer);
      this.roots.push(fish.root);
      this.place(swimmer, 0);
      swimmer.yaw = this.heading(swimmer);
      fish.root.rotation.y = swimmer.yaw;
    }
  }

  /** 拍照的候選：每隻魚一個東西 */
  candidates(): { kind: 'thing'; id: FishId; parts: Object3D[] }[] {
    return this.swimmers.map((w) => ({ kind: 'thing', id: w.id, parts: [w.root] }));
  }

  update(dt: number): void {
    if (this.still || !this.swimmers.length) return;
    this.t += dt;
    const total = this.at[this.at.length - 1]!;
    for (const w of this.swimmers) {
      w.s += w.dir * w.speed * dt;
      if (w.s < 4 || w.s > total - 4) {
        w.s = MathUtils.clamp(w.s, 4, total - 4);
        w.dir = (w.dir * -1) as 1 | -1;
      }
      // 偶爾換一條水道，慢慢游過去
      if (Math.random() < dt * 0.15) w.laneAt = Math.random() * 2 - 1;
      w.lane += (w.laneAt - w.lane) * Math.min(1, dt * 0.5);
      this.place(w, dt);
      // 身體朝游的方向慢慢轉過去（掉頭才不會瞬間轉）、尾巴左右擺
      const want = this.heading(w);
      const diff = Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw));
      w.yaw += diff * Math.min(1, dt * 3);
      w.root.rotation.y = w.yaw + Math.sin(this.t * 2.2 + w.phase) * 0.08;
      w.tail.rotation.y = Math.sin(this.t * (6 + w.speed * 3) + w.phase) * 0.5;
    }
  }

  dispose(): void {
    const seen = new Set<unknown>();
    for (const root of this.roots) {
      root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        if (!seen.has(o.geometry)) o.geometry.dispose();
        seen.add(o.geometry);
        if (!seen.has(o.material)) (o.material as MeshStandardMaterial).dispose();
        seen.add(o.material);
      });
    }
  }

  /** 路徑上離起點 s 公尺的點：[x, y, z, 半寬] 與前進方向 */
  private sample(s: number): { p: [number, number, number, number]; tx: number; tz: number } {
    const { at, path } = this;
    let lo = 0;
    let hi = at.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (at[mid]! <= s) lo = mid;
      else hi = mid;
    }
    const a = path[lo]!;
    const b = path[hi]!;
    const span = at[hi]! - at[lo]! || 1;
    const f = MathUtils.clamp((s - at[lo]!) / span, 0, 1);
    return {
      p: [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
        a[3] + (b[3] - a[3]) * f,
      ],
      tx: (b[0] - a[0]) / span,
      tz: (b[2] - a[2]) / span,
    };
  }

  private place(w: Swimmer, _dt: number): void {
    const { p, tx, tz } = this.sample(w.s);
    // 水道中間游，離岸邊至少留 0.6 公尺
    const room = Math.max(0, p[3] - 0.6 - w.thick);
    w.root.position.set(p[0] - tz * w.lane * room, p[1] - 0.04 - w.thick, p[2] + tx * w.lane * room);
  }

  private heading(w: Swimmer): number {
    const { tx, tz } = this.sample(w.s);
    // 魚的鼻子朝模型的 +x；three 的 rotation.y 為正是 +x 往 -z 轉
    return Math.atan2(-tz * w.dir, tx * w.dir);
  }
}

function buildFish(
  length: number,
  color: string,
  koi: boolean,
  shared: Map<string, MeshStandardMaterial>,
): { root: Group; tail: Group; thick: number } {
  const mat = (hex: string): MeshStandardMaterial => {
    let m = shared.get(hex);
    if (!m) {
      m = new MeshStandardMaterial({ color: hex, roughness: 0.45, metalness: 0.05 });
      shared.set(hex, m);
    }
    return m;
  };
  const root = new Group();
  root.name = koi ? 'thing_koi' : 'thing_fish';
  const body = new Mesh(new SphereGeometry(1, 14, 10), mat(color));
  const high = koi ? 0.14 : 0.17;
  body.scale.set(0.42 * length, high * length, 0.1 * length);
  root.add(body);
  // 尾巴：以尾柄為轉軸，圓錐壓扁、尖端朝後
  const tail = new Group();
  tail.position.x = -0.36 * length;
  const fin = new Mesh(new ConeGeometry(0.15 * length, 0.3 * length, 8), mat(koi ? '#F7C26A' : color));
  fin.rotation.z = Math.PI / 2;
  fin.position.x = -0.14 * length;
  fin.scale.set(1, 1, 0.22);
  tail.add(fin);
  root.add(tail);
  const dorsal = new Mesh(new ConeGeometry(0.07 * length, 0.16 * length, 6), mat(koi ? '#F7C26A' : color));
  dorsal.position.set(-0.04 * length, high * length * 0.95, 0);
  dorsal.rotation.z = -0.35;
  dorsal.scale.set(1, 1, 0.3);
  root.add(dorsal);
  for (const side of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.028 * length, 8, 6), mat('#20262B'));
    eye.position.set(0.28 * length, 0.045 * length, side * 0.075 * length);
    root.add(eye);
  }
  if (koi) {
    // 錦鯉的白斑：三塊壓扁的球貼在背上
    for (const [x, z, r] of [
      [0.15, 0.02, 0.1],
      [-0.1, -0.03, 0.12],
      [0.02, 0.0, 0.07],
    ] as const) {
      const spot = new Mesh(new SphereGeometry(1, 10, 8), mat('#FFF6E6'));
      spot.scale.set(r * length, 0.035 * length, r * 0.8 * length);
      spot.position.set(x * length, high * length * 0.88, z * length);
      root.add(spot);
    }
  }
  return { root, tail, thick: high * length };
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
