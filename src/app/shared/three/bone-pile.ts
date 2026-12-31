import {
  Box3,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Euler,
  Vector3,
} from 'three';
import { FULL, loadBones, saveBones } from '../../core/site/bone-store';

/**
 * 希戟羅之塔底下的魚骨頭：龍吃完魚往下丟，彈兩下，堆就高一點。
 * 高度只有固定幾層（FULL），堆滿了等哥布林來一把一把清掉（take），歸零再重來。
 * 骨頭就是龍手上那根的模型，整堆是一個 InstancedMesh，不多花繪製次數
 */

/** 每一層總共有幾根骨頭（第一層就是剛掉下來的那一根） */
const BONES = [0, 1, 4, 8, 13, 19];
/** 一根多長（堆在地上的、哥布林背著的）、堆滿時多寬（半徑）多高（公尺） */
const LENGTH = 1.1;
const CARRIED = 0.95;
const RADIUS = 0.95;
const HEIGHT = 1.25;
/** 掉下來：重力、往上拋多快；彈一下剩幾成、彈幾下 */
const GRAVITY = 16;
const LOB = 6;
const BOUNCE = 0.32;
const BOUNCES = 2;
/** 骨堆長高（變矮）的那一下，抖幾秒 */
const SETTLE = 0.35;

interface Falling {
  bone: Object3D;
  v: Vector3;
  hits: number;
  /** 堆高幾層 */
  layers: number;
  clink: (at: Vector3, k: number) => void;
}

export class BonePile {
  readonly root = new Group();
  private heap: InstancedMesh | null = null;
  /** 一根骨頭的樣子 */
  private sample: Mesh | null = null;
  private falling: Falling[] = [];
  private shake = 0;
  private level = loadBones();

  /** @param at 骨堆的位置（地面上的點） */
  constructor(readonly at: Vector3) {
    this.root.name = 'thing_bone_pile';
    this.root.position.copy(at);
  }

  /** 堆到第幾層 */
  get stage(): number {
    return this.level;
  }

  get full(): boolean {
    return this.level >= FULL;
  }

  /** 堆多高了（公尺） */
  get top(): number {
    return (HEIGHT * this.level) / FULL;
  }

  /** 龍載好了，拿牠手上那根骨頭來堆。骨頭跟龍一樣的材質，不用再換 */
  stock(bone: Object3D): void {
    const mesh = meshOf(bone);
    if (!mesh || this.heap) return;
    this.sample = mesh;
    const { geometry, material } = mesh;
    geometry.computeBoundingBox();
    const heap = new InstancedMesh(geometry, material as Material, BONES[FULL]);
    layOut(geometry.boundingBox!).forEach((m, i) => heap.setMatrixAt(i, m));
    heap.computeBoundingSphere();
    heap.castShadow = heap.receiveShadow = true;
    this.heap = heap;
    this.root.add(heap);
    this.show();
  }

  /** 龍丟了一根下來：從現在的位置飛到骨堆上，堆高 layers 層。clink 是落地的聲音 */
  drop(bone: Object3D, clink: Falling['clink'], layers = 1): void {
    const p = bone.position;
    const fall = Math.max(0, p.y - this.at.y - this.top);
    const t = (LOB + Math.sqrt(LOB * LOB + 2 * GRAVITY * fall)) / GRAVITY;
    const v = new Vector3((this.at.x - p.x) / t, LOB, (this.at.z - p.z) / t);
    this.falling.push({ bone, v, hits: 0, layers, clink });
  }

  /** 哥布林背上的那幾把：每層一根，交叉綁在一起 */
  bundle(): Object3D[] {
    const mesh = this.sample;
    if (!mesh) return [];
    const box = mesh.geometry.boundingBox!;
    const size = box.getSize(new Vector3());
    const scale = CARRIED / Math.max(size.x, size.y, size.z);
    return Array.from({ length: FULL }, (_, i) => {
      const one = new Mesh(mesh.geometry, mesh.material);
      one.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale);
      one.scale.setScalar(scale);
      one.castShadow = true;
      const tilt = new Group();
      tilt.add(one);
      tilt.position.set(0, i * 0.07, -i * 0.05);
      tilt.rotation.set(0.2 * (i % 2), 0.3 * i, (i % 2 ? -1 : 1) * (0.25 + i * 0.12));
      return tilt;
    });
  }

  /** 清掉一層；回傳剩幾層 */
  take(): number {
    this.set(this.level - 1);
    return this.level;
  }

  update(dt: number): void {
    this.falling = this.falling.filter((f) => !this.fall(f, dt));
    if (this.shake <= 0) return;
    this.shake = Math.max(0, this.shake - dt);
    const k = this.shake / SETTLE;
    const squash = Math.sin(k * Math.PI * 3) * 0.12 * k;
    this.root.scale.set(1 + squash, 1 - squash, 1 + squash);
  }

  /** 骨頭掉下來的每一格；停住了（進了骨堆）回傳 true */
  private fall(f: Falling, dt: number): boolean {
    const { bone, v } = f;
    v.y -= GRAVITY * dt;
    bone.position.addScaledVector(v, dt);
    const spin = 1 - f.hits / (BOUNCES + 1);
    bone.rotateY(7 * dt * spin);
    bone.rotateX(4 * dt * spin);
    const floor = this.at.y + this.top + 0.1;
    if (bone.position.y > floor || v.y > 0) return false;
    bone.position.y = floor;
    f.clink(bone.position, 1.6 * BOUNCE ** f.hits);
    if (f.hits++ < BOUNCES) {
      v.y *= -BOUNCE;
      v.x = v.z = 0;
      return false;
    }
    bone.removeFromParent();
    this.set(this.level + f.layers);
    return true;
  }

  private set(level: number): void {
    this.level = Math.min(FULL, Math.max(0, level));
    this.shake = SETTLE;
    saveBones(this.level);
    this.show();
  }

  private show(): void {
    if (this.heap) this.heap.count = BONES[this.level];
    this.root.visible = this.level > 0;
  }
}

function meshOf(bone: Object3D): Mesh | null {
  let found: Mesh | null = null;
  bone.traverse((o) => {
    if (o instanceof Mesh) found ??= o;
  });
  return found;
}

/**
 * 每根骨頭擺在哪：由下往上、越上面越靠中間，第一根平躺在正中央。
 * 位置是算好的（不是亂數），每個人看到的骨堆都一樣
 */
function layOut(box: Box3): Matrix4[] {
  const size = box.getSize(new Vector3());
  const scale = LENGTH / Math.max(size.x, size.y, size.z);
  const center = new Matrix4().makeTranslation(...box.getCenter(new Vector3()).negate().toArray());
  const out: Matrix4[] = [];
  const total = BONES[FULL];
  for (let level = 1; level <= FULL; level++) {
    const n = BONES[level] - BONES[level - 1];
    for (let i = 0; i < n; i++) {
      const k = out.length;
      const up = (level - 1) / FULL;
      const r = level === 1 ? 0 : RADIUS * (1 - up * 0.85) * (0.55 + 0.45 * ((k * 0.618) % 1));
      const a = k * 2.4;
      const lean = level === 1 ? 0 : 0.25 + 0.5 * ((k * 0.37) % 1);
      out.push(
        new Matrix4()
          .compose(
            new Vector3(Math.cos(a) * r, 0.1 + up * HEIGHT * (1 - k / total / 6), Math.sin(a) * r),
            new Quaternion().setFromEuler(new Euler(lean, a * 1.7, lean * 0.6, 'YXZ')),
            new Vector3(scale, scale, scale),
          )
          .multiply(center),
      );
    }
  }
  return out;
}
