import {
  Color,
  Group,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  SpotLight,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Look } from '../../../shared/three/look';
import { within } from '../../../shared/three/patience';
import { OwnShade } from '../../../shared/three/own-shade';
import { needsExtra, type Outfit } from '../../../core/site/outfit';
import {
  bikeFor,
  BIKES,
  type BikeModel,
  extraKit,
  HEIGHTS,
  LOOKS,
  RIDE,
  type RiderModel,
} from '../../../core/site/rider-kit';
import { Rider } from './rider';

/** 交接來的人和車（gltfpack 壓過，見 tools/ride-kit/README.md） */
const KIT = '/models/ride/kit';
/** 後來做的髮型、衣服那個檔最多等多久（毫秒） */
const EXTRA_WAIT = 15_000;
const STEER_AXIS = new Vector3(...RIDE.steerAxis).normalize();

/** 一台車（小台或大台）：模型和會動的零件 */
class Frame {
  readonly root: Object3D;
  /** 照騎士的身高放大縮小幾倍；下面的數字都是沒縮放時的，要用就乘上它 */
  size = 1;
  readonly wheelRadius: number;
  readonly metresPerTurn: number;
  /** 前後輪距（公尺）：轉彎時把手要轉多少 */
  readonly wheelbase: number;
  /** 車頭燈放哪（車身座標） */
  readonly lampAt: Vector3;
  private readonly part: Record<
    'Front' | 'WheelF' | 'WheelR' | 'Crank' | 'PedalL' | 'PedalR',
    Object3D
  >;
  private readonly paint: MeshStandardMaterial[] = [];
  private readonly basket: Object3D[] = [];
  private readonly kickstand: Object3D;

  constructor(root: Object3D, model: BikeModel, look: Look) {
    this.root = root;
    look.adopt(root);
    this.wheelRadius = BIKES[model].wheelRadius;
    this.metresPerTurn = BIKES[model].metresPerTurn;
    const get = (name: string) => {
      const obj = root.getObjectByName(name);
      if (!obj) throw new Error(`${model} 少了 ${name}`);
      return obj;
    };
    this.part = {
      Front: get('Front'),
      WheelF: get('WheelF'),
      WheelR: get('WheelR'),
      Crank: get('Crank'),
      PedalL: get('PedalL'),
      PedalR: get('PedalR'),
    };
    this.kickstand = get('Stand');
    this.park(false);
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      const name = (obj.material as MeshStandardMaterial).name;
      if (name === 'mint') this.paint.push(obj.material as MeshStandardMaterial); // 車架
    });
    // 籃子：藤編兩種顏色（wicker、wicker2）加上深色的內襯（dark），都在車頭上
    this.part.Front.traverse((obj) => {
      if (
        obj instanceof Mesh &&
        /^(wicker2?|dark)$/.test((obj.material as MeshStandardMaterial).name)
      )
        this.basket.push(obj);
    });
    root.updateMatrixWorld(true);
    const at = (obj: Object3D) => obj.getWorldPosition(new Vector3());
    this.wheelbase = at(this.part.WheelF).distanceTo(at(this.part.WheelR));
    this.lampAt = at(this.part.Front).add(new Vector3(0, 0.05, 0.12));
  }

  /** 立腳架：騎士在車上時是一腳撐地，不用腳架；騎士下車了才立 */
  park(on: boolean): void {
    this.kickstand.visible = on;
  }

  dress(o: Outfit): void {
    for (const m of new Set(this.paint)) m.color.set(o.frame);
    for (const b of this.basket) b.visible = o.basket;
    this.size = HEIGHTS[o.pick.height] ?? 1;
    this.root.scale.setScalar(this.size);
  }

  pose(wheel: number, crank: number, steer: number): void {
    const p = this.part;
    p.Front.quaternion.setFromAxisAngle(STEER_AXIS, steer);
    p.WheelF.rotation.x = p.WheelR.rotation.x = wheel;
    p.Crank.rotation.x = crank;
    p.PedalL.rotation.x = p.PedalR.rotation.x = -crank; // 踏板一直平平的
  }
}

/**
 * 借你騎的腳踏車和騎士。外面這層（root）讓場景擺位置和方向；
 * 裡面照換裝挑的人放小台（小孩）或大台（大人）的車，人坐在車上（原點一樣，放進去就坐好了）。
 * 這裡讓輪子轉、曲柄踩、把手跟著轉彎轉；停下來的時候車身往右斜，右腳放下來踩地（人的 RideStop 動畫）。
 * 模型載過就留著，換人換回來不用再下載。
 */
export class Bike {
  /** 整台車（含騎士）：場景設定它的位置與方向 */
  readonly root = new Group();
  /** 車身上的影子：每次畫之前要 update */
  readonly shade = new OwnShade(this.root);
  /** 停車時往旁邊斜的那一層（繞著輪子著地的線轉） */
  private readonly tilt = new Group();
  /** 車頭燈：天黑才亮。開關由場景管（headlight） */
  readonly lamp = new SpotLight('#fff1c9', 0, 26, 0.55, 0.6, 1.4);
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly riders = new Map<RiderModel, Promise<Rider>>();
  private readonly extras = new Set<RiderModel>();
  private readonly frames = new Map<BikeModel, Promise<Frame>>();
  private rider: Rider | null = null;
  private frame: Frame | null = null;
  /** 換裝的順序號碼：載入途中又換了，就只穿最後那一套 */
  private dressing = 0;
  private tint = new Color(1, 1, 1);
  private wheel = 0;
  private crank = 0;
  private steer = 0;
  /** 轉彎的彎度（1/公尺）：把手照這個慢慢轉過去 */
  private turn = 0;
  /** 停車的程度：0 是在騎、1 是停好一腳著地 */
  private stand = 0;
  /** 騎士下車了（去坐小螃蟹）：車子自己立著 */
  private lent = false;

  private constructor(private readonly look: Look) {
    this.root.add(this.tilt);
    this.lamp.visible = false;
    this.lamp.target.position.set(0, 0, 8);
    this.tilt.add(this.lamp, this.lamp.target);
  }

  /** 載好那一套要騎的人和車才交出來，第一個畫面就有人在騎 */
  static async load(look: Look, outfit: Outfit): Promise<Bike> {
    const bike = new Bike(look);
    await bike.setOutfit(outfit);
    return bike;
  }

  /** 騎士本人（自拍時當照片的主角量） */
  get riderRoot(): Object3D | null {
    return this.rider?.root ?? null;
  }

  /** 騎士頭頂多高（公尺）：拍照的眼睛、換裝時鏡頭看哪裡 */
  get eye(): number {
    return this.rider?.eye ?? 1.4;
  }

  /** 換裝：換了人就換模型（小孩騎小台、大人騎大台），再換衣服、臉、身形、車子的尺寸、顏色和籃子 */
  async setOutfit(o: Outfit): Promise<void> {
    const ticket = ++this.dressing;
    const look = LOOKS[o.rider];
    const [rider, frame] = await Promise.all([
      this.loadRider(look.model, needsExtra(o)),
      this.loadFrame(bikeFor(look.model)),
    ]);
    if (ticket !== this.dressing) return;
    if (frame !== this.frame) {
      if (this.frame) this.tilt.remove(this.frame.root);
      this.frame = frame;
      this.tilt.add(frame.root);
    }
    if (rider !== this.rider) {
      if (this.rider) this.tilt.remove(this.rider.root);
      this.rider = rider;
      this.tilt.add(rider.root);
      rider.setTint(this.tint);
    }
    rider.setOutfit(o);
    frame.dress(o);
    this.lamp.position.copy(frame.lampAt).multiplyScalar(frame.size);
    this.pose();
  }

  /** 騎士下車：交出去讓別人擺，車子立腳架等 */
  lend(): Rider | null {
    if (!this.rider || this.lent) return null;
    this.lent = true;
    this.tilt.remove(this.rider.root);
    this.frame?.park(true);
    this.pose();
    return this.rider;
  }

  /** 騎士回到車上 */
  takeBack(): void {
    if (!this.rider || !this.lent) return;
    this.lent = false;
    this.rider.root.position.set(0, 0, 0);
    this.rider.root.quaternion.identity();
    this.tilt.add(this.rider.root);
    this.frame?.park(false);
    this.pose();
  }

  /** 往前騎了 distance：輪子跟著轉；有踩踏板時曲柄也轉，滑行時曲柄停著（飛輪） */
  roll(distance: number, pedaling: boolean): void {
    if (!this.frame) return;
    this.wheel += distance / (this.frame.wheelRadius * this.frame.size);
    if (pedaling)
      this.crank += (distance / (this.frame.metresPerTurn * this.frame.size)) * Math.PI * 2;
    this.pose();
  }

  /** 轉彎的彎度（1/公尺，往左是正的）：把手照車子的輪距轉過去 */
  setTurn(curvature: number): void {
    this.turn = curvature;
  }

  /** 停車的程度（0～1）：車身往右斜、右腳慢慢放到地上 */
  setStand(k: number): void {
    if (k === this.stand) return;
    this.stand = k;
    this.pose();
  }

  /** 每一格叫一次：把手慢慢轉到該轉的角度、騎士眨眼、披風飄（animate 是 false 就不飄） */
  tick(dt: number, animate = true): void {
    const frame = this.frame;
    if (!frame) return;
    const want =
      clamp(Math.atan(frame.wheelbase * frame.size * this.turn), -RIDE.steer, RIDE.steer) *
      (1 - this.stand);
    const next = this.steer + (want - this.steer) * (1 - Math.exp(-dt * 6));
    if (Math.abs(next - this.steer) > 1e-4) {
      this.steer = next;
      this.pose();
    }
    this.rider?.update(dt, animate);
  }

  /** 騎士舉手揮一揮（別人的身影擦身而過時）：每一格最後叫 */
  wave(k: number, t: number): void {
    this.rider?.wave(k, t);
  }

  /** 騎士不吃光，照天色染一層 */
  setTint(tint: Color): void {
    this.tint.copy(tint);
    this.rider?.setTint(tint);
  }

  private pose(): void {
    const s = this.stand;
    // 停車的姿勢是照曲柄轉到 0（右腳在下）做的：停下來時曲柄轉回最近的那一圈
    const crank = this.crank * (1 - s) + Math.round(this.crank / (Math.PI * 2)) * Math.PI * 2 * s;
    this.tilt.rotation.z = this.lent ? 0 : RIDE.stopLean * s; // 往 -x（騎士的右邊）斜
    this.frame?.pose(this.wheel, crank, this.steer);
    if (!this.lent) this.rider?.ride(crank, this.steer, s);
  }

  /** extra：這一套有後來做的髮型或衣服，要多載一個檔；載不到就先穿別的，不擋著不讓騎 */
  private async loadRider(model: RiderModel, extra: boolean): Promise<Rider> {
    const [rider, more] = await Promise.all([
      this.loadBase(model),
      extra && !this.extras.has(model)
        ? within(
            this.loader.loadAsync(extraKit(model)).catch(() => null),
            EXTRA_WAIT,
          )
        : null,
    ]);
    if (more) {
      this.extras.add(model);
      rider.addExtra(more);
    }
    return rider;
  }

  private loadBase(model: RiderModel): Promise<Rider> {
    let p = this.riders.get(model);
    if (!p) {
      p = this.loader.loadAsync(`${KIT}/rider_${model}.glb`).then((gltf) => new Rider(gltf, model));
      p.catch(() => this.riders.delete(model)); // 載不到的話，下次再試一次
      this.riders.set(model, p);
    }
    return p;
  }

  private loadFrame(model: BikeModel): Promise<Frame> {
    let p = this.frames.get(model);
    if (!p) {
      p = this.loader.loadAsync(`${KIT}/${model}.glb`).then((gltf) => {
        const frame = new Frame(gltf.scene, model, this.look);
        this.shade.adopt(frame.root);
        return frame;
      });
      p.catch(() => this.frames.delete(model));
      this.frames.set(model, p);
    }
    return p;
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
