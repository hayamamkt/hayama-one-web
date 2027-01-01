import { Group, MathUtils, type Object3D, Vector3 } from 'three';
import type { Subject, Thing } from '../../../../core/site/photo-score';
import { type Home, nearestHome } from './bug-homes';
import type { BugModel } from './bug-models';

/** 來看蟲的人：在哪裡、多快，眼睛（鏡頭）在哪裡，是不是正拿著相機 */
export interface Visitor {
  at: Vector3;
  /** 騎多快（公尺／秒）；下車走路、坐在小螃蟹上都算安靜 */
  speed: number;
  eye: Vector3;
  shooting: boolean;
}

/** 拍照的候選：lit 是螢火蟲正亮著 */
export interface BugCandidate extends Pick<Subject, 'lit'> {
  kind: 'thing';
  id: Thing;
  parts: Object3D[];
}

/** 膽子多小：騎多快、在多近的地方會嚇到牠；安靜多久（秒）才敢回來 */
export interface Nerves {
  speed: number;
  near: number;
  calm: number;
}

/** 騎的人是不是嚇到蟲了：夠近，而且騎得太快 */
export const startles = (n: Nerves, speed: number, distance: number): boolean =>
  distance < n.near && speed > n.speed;

/** 離家多近才出現（再遠就小到看不見，不畫） */
const RANGE = 30;

export interface Bug {
  model: BugModel;
  at: Vector3;
  v: Vector3;
  goal: Vector3;
  yaw: number;
  /** 還要在這裡停多久；飛行中是 0 */
  rest: number;
  /** 大家錯開的相位 */
  phase: number;
}

/**
 * 一群同一種的蟲。全島只有這一群，永遠待在離騎的人最近的家：
 * 看不到的地方就不養，隻數固定，手機才跑得動。
 * 時間不對（白天的蟲在晚上）、附近沒有家，就縮起來不見。
 */
export abstract class Swarm {
  readonly root = new Group();
  protected home: Home | null = null;
  protected readonly bugs: Bug[];
  protected t = 0;
  /** 出來的程度：0 躲著、1 完全出來 */
  private shown = 0;
  /** 嚇到以後還要多久才回來 */
  protected scared = 0;

  constructor(
    protected readonly homes: readonly Home[],
    models: BugModel[],
    private readonly nocturnal: boolean,
    private readonly nerves: Nerves,
  ) {
    this.root.visible = false;
    this.bugs = models.map((model, i) => ({
      model,
      at: new Vector3(),
      v: new Vector3(),
      goal: new Vector3(),
      yaw: 0,
      rest: 0,
      phase: (i * 2.399) % (Math.PI * 2),
    }));
    this.root.add(...models.map((m) => m.root));
  }

  /** still 是減少動態效果：蟲停在原地，不飛也不會被嚇跑 */
  update(dt: number, who: Visitor, night: boolean, still: boolean): void {
    this.t += dt;
    const awake = night === this.nocturnal;
    const stay = this.home && (who.shooting || this.busy);
    const want = stay ? this.home : nearestHome(this.homes, this.home, who.at, RANGE);
    if (!awake || want !== this.home || !this.home) {
      this.shown = still ? 0 : Math.max(0, this.shown - dt * 3);
      if (this.shown === 0) {
        this.home = awake ? want : null;
        this.scared = 0;
        if (this.home) for (const b of this.bugs) this.settle(b, this.home);
      }
    } else this.shown = still ? 1 : Math.min(1, this.shown + dt * 2);

    this.root.visible = this.shown > 0 && !!this.home;
    if (!this.home || !this.root.visible) return;
    if (!still) {
      this.scare(dt, who, this.home);
      for (const b of this.bugs) this.move(b, dt, who, this.home);
    }
    for (const b of this.bugs) this.pose(b, still, who);
  }

  /** 一隻一個候選；躲起來的時候沒有 */
  candidates(): BugCandidate[] {
    if (!this.root.visible || this.hiding) return [];
    return this.bugs.map((b) => ({ kind: 'thing', id: this.id, parts: [b.model.root] }));
  }

  protected abstract get id(): Thing;
  /** 剛搬到這個家：每隻挑一個地方待著 */
  protected abstract settle(b: Bug, home: Home): void;
  protected abstract move(b: Bug, dt: number, who: Visitor, home: Home): void;
  /** 嚇到的那一刻 */
  protected abstract startle(who: Visitor, home: Home): void;

  /** 已經飛遠、看不見了 */
  protected get hiding(): boolean {
    return false;
  }

  /** 正在忙（蜜蜂在追人），先不搬家 */
  protected get busy(): boolean {
    return false;
  }

  /** 大小：預設照出來的程度長大縮小 */
  protected sizeOf(_b: Bug): number {
    return 1;
  }

  protected pose(b: Bug, _still: boolean, _who: Visitor): void {
    const { root } = b.model;
    root.position.copy(b.at);
    root.rotation.set(0, b.yaw, 0);
    root.scale.setScalar(Math.max(1e-3, this.shown * this.sizeOf(b)));
  }

  /** 往 goal 飛：speed 是最快多快，turn 是轉彎多靈活 */
  protected fly(b: Bug, dt: number, speed: number, turn: number): number {
    WAY.copy(b.goal).sub(b.at);
    const far = WAY.length();
    if (far > 1e-4) WAY.multiplyScalar(Math.min(speed, far * 3) / far);
    b.v.lerp(WAY, 1 - Math.exp(-dt * turn));
    b.at.addScaledVector(b.v, dt);
    if (Math.hypot(b.v.x, b.v.z) > 0.15) this.face(b, b.v, dt * 6);
    return far;
  }

  protected face(b: Bug, dir: Vector3, k: number): void {
    const want = Math.atan2(dir.x, dir.z);
    b.yaw += Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)) * (1 - Math.exp(-k));
  }

  /** 搧翅膀：open 是翅膀抬到幾度（弧度，0 是攤平） */
  protected flap(b: Bug, lift: number): void {
    const [l, r] = b.model.wings;
    if (l) l.rotation.z = lift;
    if (r) r.rotation.z = -lift;
  }

  private scare(dt: number, who: Visitor, home: Home): void {
    const d = Math.min(
      ...this.bugs.map((b) => b.at.distanceTo(who.at)),
      home.at.distanceTo(who.at),
    );
    if (startles(this.nerves, who.speed, d)) {
      if (this.scared <= 0) this.startle(who, home);
      this.scared = this.nerves.calm;
    } else this.scared = Math.max(0, this.scared - dt);
  }
}

const WAY = new Vector3();

export const spread = (n: number) => (Math.random() * 2 - 1) * n;
export const between = (a: number, b: number) => MathUtils.lerp(a, b, Math.random());
export const pickOne = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
