import { Group, Mesh, MeshStandardMaterial, type Object3D, SpotLight, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Look } from '../../../shared/three/look';
import { LOOKS, type Outfit } from '../../../core/site/outfit';
import { VroidRider } from './vroid-rider';

/**
 * 借你騎的腳踏車和騎士（模型由 tools/blender/ride_bike.py、ride_rider.py 產生：/models/ride/bike.glb）。
 * 車頭朝 +z，原點在兩輪中間的地面。這裡讓輪子轉、曲柄踩，腿依踏板位置擺好角度；
 * 停下來的時候車身往右傾，右腳離開踏板踩在地上撐著。
 * 換裝（setOutfit）：男生、女生的頭髮，上衣的款式，帽子、褲管反摺、籃子都是模型裡的物件，
 * 只顯示用得到的那幾個；顏色照材質名稱 outfit_* 改。
 * 女生換成 VRoid Studio 捏的角色（/models/ride/rider_girl.glb，見 vroid-rider.ts）：選女生時把模型裡的騎士藏起來，
 * 換她坐上去，腳一樣踩在踏板上。她的衣服是 VRoid 裡穿好的，穿搭、帽子只套在男生身上。
 */

// 下面這些尺寸跟 tools/blender/ride_bike.py 一致
const WHEEL_R = 0.34;
/** 五通（曲柄中心）的 [高度 y, z] */
const CRANK: [number, number] = [0.36, -0.04];
const CRANK_ARM = 0.17;
/** 踏板中心離車身中線多遠：兩腳各踩自己那一側，不然腳會往中間夾成內八 */
const PEDAL_X = 0.14;
/** 鞋底在踏板面上多高 */
const PEDAL_TOP = 0.03;
const THIGH = 0.44;
const SHIN = 0.46;
/** 停車時車身往右傾多少（弧度），右腳踩在地上的哪裡（車身座標，傾斜之前） */
const STAND_LEAN = 0.22;
const STAND_FOOT = { x: -0.3, y: 0.03, z: -0.1 };

interface Leg {
  thigh: Object3D;
  shin: Object3D;
  /** 1 是模型裡的 r、-1 是 l：兩邊的曲柄方向相反 */
  side: 1 | -1;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

export class Bike {
  /** 整台車（含騎士）：場景設定它的位置與方向 */
  readonly root = new Group();
  /** 停車時往旁邊傾的那一層（繞著輪子著地的線轉） */
  private readonly tilt = new Group();
  /** 車頭燈：晚上才亮 */
  readonly lamp = new SpotLight('#fff1c9', 0, 26, 0.55, 0.6, 1.4);
  private wheels: Object3D[] = [];
  private crank: Object3D | null = null;
  private legs: Leg[] = [];
  /** outfit_<部位> → 那個部位的材質 */
  private readonly paints = new Map<string, MeshStandardMaterial>();
  /** 換裝時會藏起來的物件：rider_ 後面的名字 → 物件 */
  private readonly wear = new Map<string, Object3D>();
  /** 模型裡的騎士（rider_*）：換成 VRoid 角色時整個藏起來 */
  private readonly body: Object3D[] = [];
  /** VRoid 捏的女生；載不到就用模型裡的騎士 */
  private girl: VroidRider | null = null;
  private basket: Object3D | null = null;
  private wheelAngle = 0;
  private crankAngle = 0;
  /** 停車的程度：0 是在騎、1 是停好一腳著地 */
  private stand = 0;

  static async load(look: Look): Promise<Bike> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const [gltf, girl] = await Promise.all([
      loader.loadAsync('/models/ride/bike.glb'),
      VroidRider.load('/models/ride/rider_girl.glb').catch(() => null),
    ]);
    return new Bike(gltf.scene, look, girl);
  }

  private constructor(model: Object3D, look: Look, girl: VroidRider | null) {
    look.adopt(model);
    this.tilt.add(model);
    this.root.add(this.tilt);
    const part = (name: string) => model.getObjectByName(name) ?? null;
    this.wheels = ['bike_wheel_f', 'bike_wheel_r'].map(part).filter((w): w is Object3D => !!w);
    this.crank = part('bike_crank');
    for (const [side, s] of [
      ['l', -1],
      ['r', 1],
    ] as const) {
      const thigh = part(`rider_thigh_${side}`);
      const shin = part(`rider_shin_${side}`);
      if (thigh && shin) {
        // 先在腿自己的平面上彎（x），再往外張開（z）
        thigh.rotation.order = shin.rotation.order = 'ZXY';
        this.legs.push({ thigh, shin, side: s });
      }
    }
    model.traverse((obj) => {
      if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
        const m = /^outfit_(\w+)$/.exec(obj.material.name);
        if (m) this.paints.set(m[1], obj.material);
      }
    });
    for (const name of WEAR) {
      const obj = part(`rider_${name}`);
      if (obj) this.wear.set(name, obj);
    }
    this.body.push(...model.children.filter((o) => o.name.startsWith('rider_')));
    if (girl) {
      this.girl = girl;
      girl.root.visible = false;
      this.tilt.add(girl.root);
    }
    this.basket = part('bike_basket');
    // 車頭燈：往前下方照
    this.lamp.visible = false; // 晚上才開（setNight）
    this.lamp.position.set(0, 0.85, 0.45);
    this.lamp.target.position.set(0, 0, 8);
    this.tilt.add(this.lamp, this.lamp.target);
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

  /** 停車的程度（0～1）：車身往右傾、右腳慢慢伸到地上 */
  setStand(k: number): void {
    if (k === this.stand) return;
    this.stand = k;
    this.tilt.rotation.z = STAND_LEAN * k; // 往 -x（騎士的右邊）倒
    this.pose();
  }

  /** 換裝：男生或女生、穿哪一套、帽子、車子的顏色和籃子 */
  setOutfit(o: Outfit): void {
    const vroid = o.gender === 'girl' && !!this.girl;
    if (this.girl) this.girl.root.visible = vroid;
    for (const obj of this.body) obj.visible = !vroid;
    if (this.basket) this.basket.visible = o.basket;
    this.paints.get('frame')?.color.set(o.frame);
    if (vroid) return this.pose();

    const look = LOOKS[o.look];
    const long = look.pants === 'long';
    const on = new Set<string>([
      `hair_${o.gender}`,
      `top_${look.top === 'tee' ? 'tee' : 'sweater'}`, // 帽 T 是大學 T 再加上帽子、口袋
    ]);
    if (look.top === 'hoodie') on.add('hood');
    if (o.gender === 'girl') on.add(o.hat === 'none' ? 'bun' : 'tail'); // 戴帽子就把馬尾綁低一點
    if (o.hat !== 'none') on.add(`hat_${o.hat}`);
    if (long) on.add('cuff_l').add('cuff_r');
    for (const [name, obj] of this.wear) obj.visible = on.has(name);

    const paint = (name: string, color: string) => this.paints.get(name)?.color.set(color);
    const skin = this.paints.get('skin')?.color;
    paint('top', look.topColor);
    paint('pants', look.pantsColor);
    if (skin) this.paints.get('calf')?.color.set(long ? look.pantsColor : skin); // 短褲：小腿露出來
    paint('shoe', look.shoe);
    paint('hat', look.hat);
    this.pose();
  }

  setNight(night: boolean): void {
    this.lamp.intensity = night ? 18 : 0;
    this.lamp.visible = night; // 白天車燈不亮，連算都不用算
  }

  private pose(): void {
    for (const w of this.wheels) w.rotation.x = this.wheelAngle;
    if (this.crank) this.crank.rotation.x = this.crankAngle;
    if (this.girl?.root.visible) {
      const at = (side: 1 | -1) => {
        const p = this.foot(side);
        return new Vector3(p.x, p.y, p.z);
      };
      this.girl.setFeet(at(1), at(-1)); // VRoid 的左腳在 +x
    } else {
      for (const leg of this.legs) this.poseLeg(leg);
    }
  }

  /** 腳要踩在哪：踏板上，或是停車時（騎士的右腳，-x 那一隻）踩在地上 */
  private foot(side: 1 | -1): Point {
    const a = this.crankAngle;
    // 右腳的曲柄一開始朝下，左腳朝上
    const pedal = {
      x: side * PEDAL_X,
      y: CRANK[0] - side * CRANK_ARM * Math.cos(a) + PEDAL_TOP,
      z: CRANK[1] - side * CRANK_ARM * Math.sin(a),
    };
    const k = side < 0 ? this.stand : 0;
    if (!k) return pedal;
    // 地上的那一點換到傾斜之後的車身座標：車身往右（-x）倒，地面相對地就往上抬
    const lean = STAND_LEAN * k;
    const ground = {
      x: STAND_FOOT.x * Math.cos(lean) + STAND_FOOT.y * Math.sin(lean),
      y: -STAND_FOOT.x * Math.sin(lean) + STAND_FOOT.y * Math.cos(lean),
      z: STAND_FOOT.z,
    };
    const e = k * k * (3 - 2 * k);
    return {
      x: pedal.x + (ground.x - pedal.x) * e,
      y: pedal.y + (ground.y - pedal.y) * e,
      z: pedal.z + (ground.z - pedal.z) * e,
    };
  }

  /**
   * 兩節的反向運動學：髖關節固定，腳踩在目標上，膝蓋往前彎。
   * 先算腿往外張開多少（繞 z，腳往旁邊伸的時候才有），再在張開後的平面上算膝蓋怎麼彎（繞 x）；
   * 繞 x 轉 α 時，朝下的腿會往 -z 擺（rotation.x 的方向）
   */
  private poseLeg(leg: Leg): void {
    const { thigh, shin } = leg;
    const p = this.foot(leg.side);
    const hip = thigh.position;
    const dx = p.x - hip.x;
    const spread = Math.atan2(dx, hip.y - p.y); // 往外張開的角度
    const down = Math.hypot(dx, hip.y - p.y); // 張開後的平面上，往下多遠
    const dz = p.z - hip.z;
    const d = clamp(Math.hypot(down, dz), Math.abs(THIGH - SHIN) + 0.01, THIGH + SHIN - 0.001);
    const toFoot = Math.atan2(-dz, down);
    const bend = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    const thighAngle = toFoot - bend; // 膝蓋往前（+z）
    thigh.rotation.set(thighAngle, 0, spread);
    // 膝蓋的位置：沿著張開後的「下方」走 THIGH·cos，往後走 THIGH·sin
    const kd = THIGH * Math.cos(thighAngle);
    const knee = {
      x: hip.x + kd * Math.sin(spread),
      y: hip.y - kd * Math.cos(spread),
      z: hip.z - THIGH * Math.sin(thighAngle),
    };
    shin.position.set(knee.x, knee.y, knee.z);
    const sd = Math.hypot(p.x - knee.x, knee.y - p.y);
    shin.rotation.set(Math.atan2(-(p.z - knee.z), sd), 0, spread);
  }
}

/** 換裝時要決定顯示或藏起來的物件（模型裡叫 rider_<名字>，見 tools/blender/ride_rider.py） */
const WEAR = [
  'hair_girl',
  'hair_boy',
  'bun',
  'tail',
  'top_sweater',
  'top_tee',
  'hood',
  'hat_helmet',
  'hat_straw',
  'hat_cap',
  'cuff_l',
  'cuff_r',
] as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
