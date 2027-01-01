import {
  type BufferGeometry,
  Group,
  IcosahedronGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Blend, mixColor, type PerHour } from './sky-cycle';

/** 雲擺在哪：繞著島中心的一圈（離中心多遠、多高），每朵多大 */
export interface CloudRing {
  count: number;
  inner: number;
  outer: number;
  low: number;
  high: number;
  size: number;
}

/** 白天白白的、傍晚橘裡帶紫、清晨粉粉的、晚上是帶點藍的灰（自己微微發光，才不會黑成一團） */
const TINT: PerHour<{ color: string; glow: string; glowI: number }> = {
  day: { color: '#ffffff', glow: '#ffffff', glowI: 0.28 },
  dusk: { color: '#ffc3a0', glow: '#d9657f', glowI: 0.45 },
  night: { color: '#9aa8d4', glow: '#4a5a96', glowI: 0.6 },
  dawn: { color: '#ffe2d8', glow: '#e8a0b4', glowI: 0.42 },
};
/** 整圈雲繞著島飄一圈要幾秒（很慢，不盯著看不出來在動） */
const LAP = 1500;
/** 每朵雲自己上下浮動多少（大小的比例）、多快 */
const BOB = 0.06;
const BOB_SPEED = 0.25;

/** 固定的亂數：每次打開都是同一片天空 */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 天上的雲：幾顆多面體球擠成一朵，平平的底、圓圓的頂，跟島一樣是低多邊形。
 * 不吃霧（遠遠的也是白的），不投影子，也不參與點選和拍照遮擋。
 * 葉山的島和出海騎車的島共用
 */
export class Clouds {
  readonly root = new Group();
  private readonly material = new MeshStandardMaterial({
    flatShading: true,
    roughness: 1,
    metalness: 0,
    fog: false,
    transparent: true,
  });
  private readonly puffs: { mesh: Mesh; y: number; phase: number }[] = [];
  private readonly bob: number;

  constructor(ring: CloudRing, seed = 7) {
    this.root.name = 'clouds';
    this.bob = ring.size * BOB;
    const rand = seeded(seed);
    const between = (a: number, b: number) => MathUtils.lerp(a, b, rand());
    for (let i = 0; i < ring.count; i++) {
      // 平均分在一圈上，再各自偏一點，才不會排成整齊的隊伍
      const angle = ((i + between(-0.3, 0.3)) / ring.count) * Math.PI * 2;
      const r = between(ring.inner, ring.outer);
      const y = between(ring.low, ring.high);
      const mesh = new Mesh(this.cloud(rand, ring.size * between(0.7, 1.3)), this.material);
      mesh.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
      mesh.rotation.y = between(0, Math.PI * 2);
      this.root.add(mesh);
      this.puffs.push({ mesh, y, phase: between(0, Math.PI * 2) });
    }
    this.paint({ a: 'day', b: 'day', k: 0 });
  }

  /** 每一格：整圈慢慢轉，每朵輕輕上下 */
  update(t: number): void {
    this.root.rotation.y = (t / LAP) * Math.PI * 2;
    for (const p of this.puffs)
      p.mesh.position.y = p.y + Math.sin(t * BOB_SPEED + p.phase) * this.bob;
  }

  /** 照天色上色 */
  paint(m: Blend): void {
    const [a, b] = [TINT[m.a], TINT[m.b]];
    mixColor(this.material.color, m, a.color, b.color);
    mixColor(this.material.emissive, m, a.glow, b.glow);
    this.material.emissiveIntensity = a.glowI + (b.glowI - a.glowI) * m.k;
  }

  /** 淡入淡出（出海時的霧裡看不到雲） */
  setOpacity(opacity: number): void {
    this.material.opacity = opacity;
    this.root.visible = opacity > 0.01;
  }

  /** 一朵雲：中間一顆大的，兩邊排幾顆小的，底下削平 */
  private cloud(rand: () => number, size: number): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const n = 3 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const side = n === 1 ? 0 : i / (n - 1) - 0.5; // -0.5（左）到 0.5（右）
      const r = size * (0.55 + 0.45 * (1 - Math.abs(side) * 2)) * (0.85 + rand() * 0.3);
      const g = new IcosahedronGeometry(r, 1);
      g.scale(1, 0.75, 0.9);
      g.translate(side * size * 2.2, r * 0.25, (rand() - 0.5) * size * 0.5);
      // 底下削平：低於雲底的點都壓到同一個高度
      const pos = g.attributes['position'];
      for (let k = 0; k < pos.count; k++) if (pos.getY(k) < 0) pos.setY(k, 0);
      parts.push(g);
    }
    const merged = mergeGeometries(parts)!;
    for (const g of parts) g.dispose();
    return merged;
  }
}
