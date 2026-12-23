import { type Object3D, Quaternion, type Scene, Vector3 } from 'three';
import type { Walker } from '../../../shared/three/walker';
import type { Bike } from './bike';
import type { Rider } from './rider';

/**
 * 坐街機小螃蟹：騎士下車走到牠旁邊、跳上去坐好，讓牠載著繞圈；要下來就等牠停好，跳下來走回腳踏車。
 * 一路上騎士都放在場景裡（世界座標），腳踏車立著腳架在路邊等。
 *
 * 坐著的姿勢：騎腳踏車的姿勢往前傾一點，手腳用兩節骨頭的反向運動學（reach）
 * 伸到模型留好的把手（HandL／HandR）和踏腳（RestL／RestR）上。大人小孩身高不同，搆不到就往前坐一點
 */
type Step = 'walk' | 'hopUp' | 'on' | 'hopDown' | 'back' | 'mount';

/** 走路多快（公尺／秒，照身高縮放）、跳一下要幾秒、跳多高 */
const PACE = 1.7;
const HOP_TIME = 0.55;
const HOP_UP = 0.45;
/** 站在小螃蟹旁邊多遠、站在腳踏車旁邊多遠 */
const BESIDE = 1.75;
const BIKE_BESIDE = 0.45;
/** 坐著：骨盆離坐墊多高、身體往前傾幾弧度、最多往前坐多少 */
const HIP_UP = 0.08;
const LEAN = 0.3;
const FORWARD_MAX = 0.5;

/** 手握在把手的哪裡：從握把往中間靠一點（握把很開，手短的人才不會張成大字） */
const GRIP_IN = 0.14;
/** 手掌、腳掌的長度：手腕要停在握把後面一點，手指才剛好握住 */
const PALM = 0.06;

/** pair 是另一邊的同一個點；手往中間靠、往後退，腳往上抬（腳踝離踏腳有一段） */
const LIMBS = [
  {
    bones: ['UpperArmL', 'LowerArmL', 'HandL'],
    to: 'HandL',
    pair: 'HandR',
    in: GRIP_IN,
    back: PALM,
    up: 0.03,
  },
  {
    bones: ['UpperArmR', 'LowerArmR', 'HandR'],
    to: 'HandR',
    pair: 'HandL',
    in: GRIP_IN,
    back: PALM,
    up: 0.03,
  },
  {
    bones: ['UpperLegL', 'LowerLegL', 'FootL'],
    to: 'RestL',
    pair: 'RestR',
    in: 0,
    back: PALM,
    up: 0.08,
  },
  {
    bones: ['UpperLegR', 'LowerLegR', 'FootR'],
    to: 'RestR',
    pair: 'RestL',
    in: 0,
    back: PALM,
    up: 0.08,
  },
] as const;

interface Limb {
  bones: [Object3D, Object3D, Object3D];
  target: Object3D;
  pair: Object3D;
  in: number;
  back: number;
  up: number;
}

export class CrabRide {
  private readonly rider: Rider;
  private readonly body: Object3D;
  private readonly seat: Object3D;
  private readonly hips: Object3D;
  private readonly spine: Object3D;
  private readonly limbs: Limb[];
  /** 坐著時手腳、背的骨頭原本的角度（動畫只在姿勢變了才重寫，每一格都要從這裡重新擺） */
  private rest: Map<Object3D, Quaternion> | null = null;
  /** 手掌、腳掌騎腳踏車時的方向（相對於騎士） */
  private readonly palms = new Map<Object3D, Quaternion>();
  private forward = 0;
  private step: Step = 'walk';
  private hop = 0;
  private readonly from = new Vector3();
  private readonly fromTurn = new Quaternion();
  private wantOff = false;

  private constructor(
    private readonly walker: Walker,
    private readonly bike: Bike,
    rider: Rider,
  ) {
    this.rider = rider;
    this.body = rider.root;
    const get = (root: Object3D, name: string) => {
      const o = root.getObjectByName(name);
      if (!o) throw new Error(`坐小螃蟹少了 ${name}`);
      return o;
    };
    this.seat = get(walker.root, 'Seat');
    this.hips = get(this.body, 'Hips');
    this.spine = get(this.body, 'Spine');
    this.limbs = LIMBS.map(({ bones, to, pair, ...shift }) => ({
      bones: bones.map((n) => get(this.body, n)) as Limb['bones'],
      target: get(walker.root, to),
      pair: get(walker.root, pair),
      ...shift,
    }));
  }

  /** 騎士下車走過去。沒有騎士（還在換裝）就是 null */
  static start(walker: Walker, bike: Bike, scene: Scene): CrabRide | null {
    const rider = bike.lend();
    if (!rider) return null;
    const ride = new CrabRide(walker, bike, rider);
    scene.add(rider.root);
    rider.root.position.copy(ride.besideBike());
    rider.root.quaternion.copy(bike.root.quaternion);
    walker.hold();
    return ride;
  }

  /** 坐好了（可以自拍、可以下來） */
  get seated(): boolean {
    return this.step === 'on' && !this.wantOff;
  }

  /** 鏡頭跟著誰：坐著（和跳上跳下）看小螃蟹，走路看騎士 */
  get focus(): Object3D {
    return this.step === 'walk' || this.step === 'back' || this.step === 'mount'
      ? this.body
      : this.walker.root;
  }

  /** 騎士的頭（世界座標） */
  head(out: Vector3): Vector3 {
    return (this.body.getObjectByName('Head') ?? this.body).getWorldPosition(out);
  }

  /** 想下來了：等小螃蟹停好就跳 */
  getOff(): void {
    if (!this.seated) return;
    this.wantOff = true;
    this.walker.hold();
  }

  /** 小螃蟹更新過之後叫；騎士回到腳踏車上了就回傳 true */
  update(dt: number): boolean {
    switch (this.step) {
      case 'walk': {
        const there = this.walkTo(this.besideWalker(), dt);
        if (there) this.face(this.walker.root.position, dt);
        if (there && this.walker.waiting) this.jump('hopUp');
        break;
      }
      case 'hopUp':
        this.sitDown();
        if (this.fly(dt)) {
          this.step = 'on';
          this.walker.release();
        }
        break;
      case 'on':
        this.sitDown();
        if (this.wantOff && this.walker.waiting) this.jump('hopDown');
        break;
      case 'hopDown':
        this.standUp();
        this.rider.stroll(dt, 0);
        this.body.position.copy(this.besideWalker());
        if (this.fly(dt)) {
          this.step = 'back';
          this.walker.release();
        }
        break;
      case 'back':
        if (this.walkTo(this.besideBike(), dt)) this.jump('mount');
        break;
      case 'mount':
        this.rider.ride(0, 0, 1);
        this.body.position.copy(this.bike.root.position);
        this.body.quaternion.copy(this.bike.root.quaternion);
        if (this.fly(dt)) {
          this.bike.takeBack();
          return true;
        }
        break;
    }
    return false;
  }

  // ---------------------------------------------------------------- 走路、跳

  /** 小螃蟹靠腳踏車的那一側 */
  private besideWalker(): Vector3 {
    const { position, quaternion } = this.walker.root;
    const side = new Vector3(1, 0, 0).applyQuaternion(quaternion);
    if (side.dot(this.bike.root.position.clone().sub(position)) < 0) side.negate();
    return side.multiplyScalar(BESIDE).add(position);
  }

  /** 腳踏車靠小螃蟹的那一側 */
  private besideBike(): Vector3 {
    const { position, quaternion } = this.bike.root;
    const side = new Vector3(1, 0, 0).applyQuaternion(quaternion).setY(0).normalize();
    if (side.dot(this.walker.root.position.clone().sub(position)) < 0) side.negate();
    return side.multiplyScalar(BIKE_BESIDE).add(position);
  }

  /** 走過去一步；到了回傳 true（站著等） */
  private walkTo(goal: Vector3, dt: number): boolean {
    const p = this.body.position;
    const left = Math.hypot(goal.x - p.x, goal.z - p.z);
    const step = Math.min(left, PACE * this.rider.eye * dt);
    if (left > 0.3) this.face(goal, dt);
    if (left > 0) p.lerp(goal, step / left);
    this.rider.stroll(dt, step);
    return left - step < 0.02;
  }

  private face(goal: Vector3, dt: number): void {
    const p = this.body.position;
    const yaw = Math.atan2(goal.x - p.x, goal.z - p.z);
    const turn = new Quaternion().setFromAxisAngle(UP, yaw);
    this.body.quaternion.slerp(turn, 1 - Math.exp(-dt * 10));
  }

  private jump(step: 'hopUp' | 'hopDown' | 'mount'): void {
    this.step = step;
    this.hop = 0;
    this.from.copy(this.body.position);
    this.fromTurn.copy(this.body.quaternion);
  }

  /** 騎士已經擺在要去的地方：照進度從起跳的地方飛過去（中間高一點）。到了回傳 true */
  private fly(dt: number): boolean {
    this.hop = Math.min(1, this.hop + dt / HOP_TIME);
    const k = this.hop * this.hop * (3 - 2 * this.hop);
    const { position, quaternion } = this.body;
    position.lerpVectors(this.from, position.clone(), k);
    position.y += Math.sin(this.hop * Math.PI) * HOP_UP;
    quaternion.slerpQuaternions(this.fromTurn, quaternion.clone(), k);
    return this.hop >= 1;
  }

  // ---------------------------------------------------------------- 坐著

  private sitDown(): void {
    if (!this.rest) {
      this.rider.ride(Math.PI / 2); // 兩腳一樣高
      const bones = [this.spine, ...this.limbs.flatMap((l) => l.bones)];
      this.rest = new Map(bones.map((b) => [b, b.quaternion.clone()]));
      this.body.updateMatrixWorld(true);
      const inv = this.body.getWorldQuaternion(new Quaternion()).invert();
      for (const { bones } of this.limbs) {
        const q = bones[2].getWorldQuaternion(new Quaternion());
        this.palms.set(bones[2], q.premultiply(inv));
      }
      this.place(0);
      this.forward = this.scoot();
    }
    this.place(this.forward);
    // 手掌、腳掌的方向照騎腳踏車時的樣子（朝前握著、踩平），不跟著手臂歪
    const flat = this.limbs.map(({ bones }) => this.palms.get(bones[2])!);
    this.limbs.forEach((limb, i) => {
      reach(limb.bones, this.goal(limb));
      const end = limb.bones[2];
      const parent = end.parent!.getWorldQuaternion(new Quaternion());
      end.quaternion.copy(parent.invert()).multiply(this.body.quaternion).multiply(flat[i]);
    });
  }

  private standUp(): void {
    if (!this.rest) return;
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    this.rest = null;
  }

  /** 骨盆放到坐墊上（往前挪 forward 公尺）、跟著小螃蟹的方向、身體前傾 */
  private place(forward: number): void {
    const { body, walker } = this;
    for (const [bone, q] of this.rest!) bone.quaternion.copy(q);
    walker.root.updateMatrixWorld(true);
    body.quaternion.copy(walker.root.quaternion);
    const at = this.seat.getWorldPosition(new Vector3());
    at.add(new Vector3(0, HIP_UP, forward).applyQuaternion(body.quaternion));
    body.updateMatrixWorld(true);
    const hips = this.hips.getWorldPosition(new Vector3()).sub(body.position);
    body.position.copy(at).sub(hips);
    const right = new Vector3(1, 0, 0).applyQuaternion(body.quaternion);
    body.updateMatrixWorld(true);
    turn(this.spine, new Quaternion().setFromAxisAngle(right, LEAN));
  }

  /** 手腕、腳踝要去的地方（世界座標） */
  private goal(limb: Limb): Vector3 {
    const at = limb.target.getWorldPosition(new Vector3());
    at.lerp(limb.pair.getWorldPosition(new Vector3()), limb.in);
    return at.add(new Vector3(0, limb.up, -limb.back).applyQuaternion(this.body.quaternion));
  }

  /** 要往前坐多少，手才搆得到把手 */
  private scoot(): number {
    const [a, b, c] = this.limbs[0].bones.map((o) => o.getWorldPosition(new Vector3()));
    const arm = (a.distanceTo(b) + b.distanceTo(c)) * 0.95;
    const to = this.goal(this.limbs[0]).sub(a);
    to.applyQuaternion(this.body.quaternion.clone().invert());
    const room = Math.sqrt(Math.max(0, arm * arm - to.x * to.x - to.y * to.y));
    return Math.min(FORWARD_MAX, Math.max(0, to.z - room));
  }
}

const UP = new Vector3(0, 1, 0);

/** 骨頭在世界座標裡多轉 q */
function turn(bone: Object3D, q: Quaternion): void {
  const parent = bone.parent!.getWorldQuaternion(new Quaternion());
  bone.quaternion.premultiply(parent).premultiply(q).premultiply(parent.invert());
  bone.updateMatrixWorld(true);
}

/** 兩節骨頭（上臂＋前臂、大腿＋小腿）伸到 goal；手肘、膝蓋照原本彎的方向彎，太遠就伸直 */
export function reach([upper, lower, end]: Limb['bones'], goal: Vector3): void {
  const at = (o: Object3D) => o.getWorldPosition(new Vector3());
  const a = at(upper);
  const b = at(lower);
  const c = at(end);
  const l1 = a.distanceTo(b);
  const l2 = b.distanceTo(c);
  const dir = goal.clone().sub(a);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.98);
  dir.normalize();
  const bend = b.clone().sub(a);
  bend.addScaledVector(dir, -bend.dot(dir)).normalize();
  const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const joint = dir
    .clone()
    .multiplyScalar(cos)
    .addScaledVector(bend, Math.sqrt(1 - cos * cos));
  const arc = (from: Vector3, to: Vector3) =>
    new Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
  turn(upper, arc(b.clone().sub(a), joint));
  const knee = at(lower);
  turn(lower, arc(at(end).sub(knee), a.addScaledVector(dir, d).sub(knee)));
}
