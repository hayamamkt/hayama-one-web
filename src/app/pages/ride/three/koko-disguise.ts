import {
  BackSide,
  BufferGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
} from 'three';
import type { Disguise } from '../../../core/site/koko-branch';

/**
 * 離島分店店長的變裝：貼歪的假鬍子、墨鏡、草帽。掛在摳摳的頭骨上，跟著頭一起動；
 * 被認出來時配件會掉下來（slip），過一下再趕快戴回去。
 * 座標照 koko.glb 的 HeadMid：眼睛在 y 0.01、嘴巴在 y -0.07、臉的正面約 z 0.27。
 */
const BONE = 'HeadMid';
/** 掉下來到戴回去幾秒：前一段掉下去，中間愣住，最後一段戴回去 */
const SLIP = 2.4;
const FALL = 0.45;
const BACK = 0.35;
/** 描邊多粗，跟摳摳身上的線差不多 */
const LINE = 0.007;
const INK = new MeshBasicMaterial({ color: '#1d1512', side: BackSide });

interface Prop {
  root: Group;
  /** 掉到底的時候在哪、歪多少（跟戴好的時候比） */
  drop: { at: Vector3; tilt: number };
}

const PROPS: Readonly<Record<Disguise, () => Prop>> = {
  mustache: () => {
    const hair = new MeshStandardMaterial({ color: '#3a2a22', roughness: 0.8 });
    const root = new Group();
    for (const side of [-1, 1]) {
      const curl = new CatmullRomCurve3([
        new Vector3(0, 0.006, 0),
        new Vector3(side * 0.06, -0.012, -0.004),
        new Vector3(side * 0.115, -0.004, -0.02),
        new Vector3(side * 0.15, 0.034, -0.04),
      ]);
      root.add(...inked(taper(curl, 0.027), hair));
    }
    root.position.set(0.012, -0.03, 0.288);
    root.rotation.z = -0.24; // 貼歪了
    return { root, drop: { at: new Vector3(0.03, -0.3, 0.05), tilt: 1.1 } };
  },
  shades: () => {
    const glass = new MeshStandardMaterial({ color: '#17181d', roughness: 0.18, metalness: 0.2 });
    const root = new Group();
    for (const side of [-1, 1]) {
      const lens = new CylinderGeometry(0.078, 0.07, 0.022, 20).rotateX(Math.PI / 2);
      lens
        .scale(1.12, 0.92, 1)
        .rotateY(side * 0.3)
        .translate(side * 0.1, 0, 0);
      const arm = new CylinderGeometry(0.009, 0.009, 0.24, 6).rotateX(Math.PI / 2);
      arm.rotateY(side * 0.36).translate(side * 0.225, 0.014, -0.13);
      root.add(...inked(lens, glass), ...inked(arm, glass));
    }
    const bridge = new CylinderGeometry(0.01, 0.01, 0.08, 6).rotateZ(Math.PI / 2);
    root.add(...inked(bridge.translate(0, 0.016, 0.012), glass));
    root.position.set(0, 0.014, 0.282);
    return { root, drop: { at: new Vector3(0, -0.085, 0.02), tilt: 0.3 } };
  },
  straw: () => {
    const straw = new MeshStandardMaterial({
      color: '#e6bf62',
      roughness: 0.9,
      emissive: '#a07a2a',
    });
    const band = new MeshStandardMaterial({ color: '#d8322e', roughness: 0.7 });
    const root = new Group();
    const brim = new CylinderGeometry(0.43, 0.46, 0.022, 28);
    const crown = new SphereGeometry(0.255, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(
      1,
      0.72,
      1,
    );
    const ribbon = new TorusGeometry(0.252, 0.02, 8, 28)
      .rotateX(Math.PI / 2)
      .translate(0, 0.028, 0);
    // 帽簷底下一圈圈的編織紋
    for (const r of [0.3, 0.35, 0.4]) {
      const weave = new TorusGeometry(r, 0.0035, 4, 36).rotateX(Math.PI / 2);
      root.add(new Mesh(weave.translate(0, -0.012, 0), INK));
    }
    root.add(...inked(brim, straw), ...inked(crown, straw), ...inked(ribbon, band));
    root.position.set(0, 0.235, -0.075);
    root.rotation.set(-0.62, 0, 0.09); // 往後戴，從櫃檯前面看得到整圈帽簷
    return { root, drop: { at: new Vector3(0.62, 0.16, 0.1), tilt: -1.3 } };
  },
};

export class KokoDisguise {
  private readonly root: Group;
  private readonly home: Vector3;
  private readonly tilt: number;
  private readonly drop: Prop['drop'];
  /** 掉下來以後過了幾秒；null 是戴得好好的 */
  private time: number | null = null;

  private constructor({ root, drop }: Prop, head: Object3D) {
    this.root = root;
    this.home = root.position.clone();
    this.tilt = root.rotation.z;
    this.drop = drop;
    head.add(root);
  }

  static wear(koko: Object3D, look: Disguise): KokoDisguise | null {
    const head = koko.getObjectByName(BONE);
    return head ? new KokoDisguise(PROPS[look](), head) : null;
  }

  /** 掉下來，等一下自己戴回去 */
  slip(): void {
    this.time ??= 0;
  }

  update(dt: number): void {
    if (this.time === null) return;
    this.time += dt;
    const down = MathUtils.clamp(this.time / FALL, 0, 1);
    const up = MathUtils.clamp((this.time - (SLIP - BACK)) / BACK, 0, 1);
    const k = down * down * (1 - MathUtils.smoothstep(up, 0, 1));
    this.root.position.copy(this.home).addScaledVector(this.drop.at, k);
    this.root.rotation.z = this.tilt + this.drop.tilt * k;
    if (this.time >= SLIP) this.time = null;
  }
}

/** 一塊形狀加上描邊：同一個形狀沿著法線撐開一點，只畫背面 */
function inked(shape: BufferGeometry, material: MeshStandardMaterial): Mesh[] {
  const hull = shape.clone();
  const [pos, normal] = [hull.attributes['position']!, hull.attributes['normal']!];
  for (let i = 0; i < pos.count; i++)
    pos.setXYZ(
      i,
      pos.getX(i) + normal.getX(i) * LINE,
      pos.getY(i) + normal.getY(i) * LINE,
      pos.getZ(i) + normal.getZ(i) * LINE,
    );
  const body = new Mesh(shape, material);
  body.castShadow = true;
  return [body, new Mesh(hull, INK)];
}

/** 沿著曲線、越到尾巴越細的管子 */
function taper(curve: CatmullRomCurve3, radius: number): BufferGeometry {
  const [along, around] = [14, 8];
  const tube = new TubeGeometry(curve, along, radius, around);
  const pos = tube.attributes['position']!;
  const [p, center] = [new Vector3(), new Vector3()];
  for (let i = 0; i <= along; i++) {
    curve.getPointAt(i / along, center);
    const k = 1 - 0.88 * (i / along) ** 1.6;
    for (let j = 0; j <= around; j++) {
      const n = i * (around + 1) + j;
      p.fromBufferAttribute(pos, n).sub(center).multiplyScalar(k).add(center);
      pos.setXYZ(n, p.x, p.y, p.z);
    }
  }
  tube.computeVertexNormals();
  return tube;
}
