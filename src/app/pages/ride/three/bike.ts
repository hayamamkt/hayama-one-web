import { Group, type Object3D, SpotLight } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Look } from '../../../shared/three/look';

/**
 * 借你騎的腳踏車和騎士（模型由 tools/blender/build_ride.py 產生：/models/ride/bike.glb）。
 * 車頭朝 +z，原點在兩輪中間的地面。這裡讓輪子轉、曲柄踩，腿依踏板位置擺好角度。
 */

// 下面這些尺寸跟 build_ride.py 一致
const WHEEL_R = 0.34;
/** 五通（曲柄中心）的 [高度 y, z] */
const CRANK: [number, number] = [0.36, -0.04];
const CRANK_ARM = 0.17;
/** 鞋底在踏板面上多高 */
const PEDAL_TOP = 0.03;
const THIGH = 0.44;
const SHIN = 0.46;

interface Leg {
  thigh: Object3D;
  shin: Object3D;
  /** 1 是右腳、-1 是左腳：兩邊的曲柄方向相反 */
  side: 1 | -1;
}

export class Bike {
  /** 整台車（含騎士）：場景設定它的位置與方向 */
  readonly root = new Group();
  /** 車頭燈：晚上才亮 */
  readonly lamp = new SpotLight('#fff1c9', 0, 26, 0.55, 0.6, 1.4);
  private wheels: Object3D[] = [];
  private crank: Object3D | null = null;
  private legs: Leg[] = [];
  private wheelAngle = 0;
  private crankAngle = 0;

  static async load(look: Look): Promise<Bike> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync('/models/ride/bike.glb');
    return new Bike(gltf.scene, look);
  }

  private constructor(model: Object3D, look: Look) {
    look.adopt(model);
    this.root.add(model);
    const part = (name: string) => model.getObjectByName(name) ?? null;
    this.wheels = ['bike_wheel_f', 'bike_wheel_r'].map(part).filter((w): w is Object3D => !!w);
    this.crank = part('bike_crank');
    for (const [side, s] of [
      ['l', -1],
      ['r', 1],
    ] as const) {
      const thigh = part(`rider_thigh_${side}`);
      const shin = part(`rider_shin_${side}`);
      if (thigh && shin) this.legs.push({ thigh, shin, side: s });
    }
    // 車頭燈：往前下方照
    this.lamp.position.set(0, 0.85, 0.45);
    this.lamp.target.position.set(0, 0, 8);
    this.root.add(this.lamp, this.lamp.target);
    this.pose();
  }

  /**
   * 往前騎了 distance：輪子跟著轉；有踩踏板（pedaling）時曲柄也轉，滑行時曲柄停著（飛輪）
   */
  roll(distance: number, pedaling: boolean): void {
    this.wheelAngle += distance / WHEEL_R;
    // 齒比：踩一圈大約前進 2.6
    if (pedaling) this.crankAngle += (distance / 2.6) * Math.PI * 2;
    this.pose();
  }

  setNight(night: boolean): void {
    this.lamp.intensity = night ? 18 : 0;
  }

  private pose(): void {
    for (const w of this.wheels) w.rotation.x = this.wheelAngle;
    if (this.crank) this.crank.rotation.x = this.crankAngle;
    for (const leg of this.legs) this.poseLeg(leg);
  }

  /**
   * 兩節的反向運動學：髖關節固定，腳踩在踏板上，膝蓋往前彎。
   * 全部在車身的 y-z 平面上算；繞 x 轉 α 時，朝下的腿會往 -z 擺（rotation.x 的方向）
   */
  private poseLeg({ thigh, shin, side }: Leg): void {
    const a = this.crankAngle;
    // 右腳的曲柄一開始朝下，左腳朝上
    const py = CRANK[0] - side * CRANK_ARM * Math.cos(a) + PEDAL_TOP;
    const pz = CRANK[1] - side * CRANK_ARM * Math.sin(a);
    const hy = thigh.position.y;
    const hz = thigh.position.z;
    const dy = py - hy;
    const dz = pz - hz;
    const d = clamp(Math.hypot(dy, dz), Math.abs(THIGH - SHIN) + 0.01, THIGH + SHIN - 0.001);
    const toFoot = Math.atan2(-dz, -dy);
    const bend = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    const thighAngle = toFoot - bend; // 膝蓋往前（+z）
    thigh.rotation.x = thighAngle;
    const ky = hy - THIGH * Math.cos(thighAngle);
    const kz = hz - THIGH * Math.sin(thighAngle);
    shin.position.set(shin.position.x, ky, kz);
    shin.rotation.x = Math.atan2(-(pz - kz), -(py - ky));
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
