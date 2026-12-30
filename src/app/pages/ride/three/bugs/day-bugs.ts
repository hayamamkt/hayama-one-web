import { Vector3 } from 'three';
import type { Thing } from '../../../../core/site/photo-score';
import type { Home } from './bug-homes';
import type { BugModels } from './bug-models';
import { between, type Bug, pickOne, spread, Swarm, type Visitor } from './swarm';

/** 逃跑的那幾秒還拍得到背影，之後就飛遠了 */
const LEAVING = 5;

/** 蝴蝶：在花叢間飛，偶爾停在花上慢慢開合翅膀。騎太快經過就全部飛走，安靜一陣子才回來 */
export class Butterflies extends Swarm {
  /** 飛走幾秒了；沒在逃是 -1 */
  private fled = -1;

  constructor(homes: readonly Home[], models: BugModels) {
    const looks = [
      ['#ffb03b', '#5b3420'],
      ['#fff4dc', '#e9a23b'],
      ['#6fb7ff', '#27477f'],
      ['#ff8fb0', '#8a3557'],
      ['#ffe36b', '#8a6a1c'],
      ['#c9a3ff', '#54387f'],
    ] as const;
    super(
      homes,
      looks.map(([color, tip]) => models.butterfly(color, tip)),
      false,
      { speed: 3.2, near: 9, calm: 9 },
    );
  }

  protected get id(): Thing {
    return this.fled >= 0 ? 'butterfly_away' : 'butterfly';
  }

  protected override get hiding(): boolean {
    return this.fled > LEAVING;
  }

  protected settle(b: Bug, home: Home): void {
    this.fled = -1;
    this.wander(b, home, true);
    b.at.copy(b.goal);
    b.rest = between(0, 3);
  }

  protected startle(who: Visitor): void {
    if (this.fled >= 0) return;
    this.fled = 0;
    for (const b of this.bugs) {
      AWAY.copy(b.at).sub(who.at).setY(0).normalize().multiplyScalar(between(10, 16));
      b.goal.copy(b.at).add(AWAY);
      b.goal.x += spread(5);
      b.goal.z += spread(5);
      b.goal.y += between(6, 10);
      b.rest = 0;
    }
  }

  override update(dt: number, who: Visitor, night: boolean, still: boolean): void {
    if (this.fled >= 0) {
      this.fled += dt;
      if (this.scared <= 0 && this.home) {
        this.fled = -1; // 沒事了：從現在的地方慢慢飛回花上
        for (const b of this.bugs) this.wander(b, this.home, true);
      }
    }
    super.update(dt, who, night, still);
  }

  protected move(b: Bug, dt: number, who: Visitor, home: Home): void {
    if (this.fled >= 0) return void this.fly(b, dt, 3.4, 2.5);
    b.rest -= dt;
    if (b.rest > 0) return void b.v.setScalar(0);
    if (this.fly(b, dt, 1.5, 2.2) > 0.12) return;
    if (b.goal.distanceTo(home.at) < 9 && Math.random() < 0.55) b.rest = between(2.5, 6);
    this.wander(b, home, Math.random() < 0.7);
  }

  protected override sizeOf(): number {
    return this.hiding ? 0 : 1;
  }

  protected override pose(b: Bug, still: boolean, who: Visitor): void {
    super.pose(b, still, who);
    const flying = b.rest <= 0 && !still;
    if (flying) b.model.root.position.y += Math.sin(this.t * 5 + b.phase) * 0.07;
    // 飛的時候搧得快；停著的時候慢慢開、慢慢合
    const beat = Math.sin(this.t * (flying ? 21 : 1.7) + b.phase);
    this.flap(b, still ? 0.35 : flying ? 0.25 + beat * 0.85 : 0.75 + beat * 0.55);
  }

  /** 下一個去處：某一朵花的頂端，或花叢上面的半空中 */
  private wander(b: Bug, home: Home, land: boolean): void {
    b.goal.copy(pickOne(home.perches));
    b.goal.x += spread(0.25);
    b.goal.z += spread(0.25);
    b.goal.y += land ? 0.04 : between(0.4, 1.3);
  }
}

/** 拍蜜蜂時離多近算太近（公尺）、會被追幾秒 */
const TOO_CLOSE = 5.5;
const CHASE = 5;

/** 蜜蜂：繞著向日葵的花盤轉，不怕人；拿相機湊太近，牠們會追著人跑一小段 */
export class Bees extends Swarm {
  private angry = 0;

  constructor(homes: readonly Home[], models: BugModels) {
    super(
      homes,
      Array.from({ length: 5 }, () => models.bee()),
      false,
      { speed: 7.5, near: 4, calm: 2 },
    );
  }

  /** 按了快門：站太近就惹到牠們了 */
  snapped(eye: Vector3): void {
    if (this.root.visible && this.bugs.some((b) => b.at.distanceTo(eye) < TOO_CLOSE))
      this.angry = CHASE;
  }

  protected get id(): Thing {
    return 'bee';
  }

  protected override get busy(): boolean {
    return this.angry > 0;
  }

  protected settle(b: Bug, home: Home): void {
    this.angry = 0;
    this.hover(b, home, null);
    b.at.copy(b.goal);
    b.rest = between(0, 1);
  }

  protected startle(_who: Visitor, home: Home): void {
    for (const b of this.bugs) this.hover(b, home, null);
  }

  protected move(b: Bug, dt: number, who: Visitor, home: Home): void {
    if (this.angry > 0) {
      // 收起相機騎走才開始數：至少會追一小段
      if (!who.shooting) this.angry -= dt / this.bugs.length;
      const a = this.t * 2.6 + b.phase;
      const r = 1.7 + 0.4 * Math.sin(a * 0.7);
      b.goal.set(
        who.at.x + Math.sin(a) * r,
        who.at.y + 1.6 + 0.35 * Math.sin(a * 1.7),
        who.at.z + Math.cos(a) * r,
      );
      if (this.angry <= 0) this.hover(b, home, null);
      return void this.fly(b, dt, 8, 5);
    }
    if (this.fly(b, dt, b.at.distanceTo(home.at) > 8 ? 6 : 1.6, 4) > 0.15) return;
    b.rest -= dt;
    if (b.rest <= 0) this.hover(b, home, who);
  }

  protected override pose(b: Bug, still: boolean, who: Visitor): void {
    super.pose(b, still, who);
    if (still) return this.flap(b, 0.4);
    b.model.root.position.y += Math.sin(this.t * 6 + b.phase) * 0.04;
    this.flap(b, 0.35 + Math.sin(this.t * 70 + b.phase) * 0.5);
  }

  /** 挑一個花盤，在它前面（靠騎的人這一側多一點）停一下 */
  private hover(b: Bug, home: Home, who: Visitor | null): void {
    const head = pickOne(home.perches);
    const side = who ? Math.atan2(who.at.x - head.x, who.at.z - head.z) : between(-3, 3);
    const a = side + spread(1.3);
    const r = between(0.75, 1.15);
    b.goal.set(head.x + Math.sin(a) * r, head.y + spread(0.4), head.z + Math.cos(a) * r);
    b.rest = between(0.3, 1.2);
  }
}

/** 蜻蜓：停在河邊的草尖上，過幾秒就換位置；嚇到了馬上換一個離人遠的 */
export class Dragonflies extends Swarm {
  constructor(homes: readonly Home[], models: BugModels) {
    super(
      homes,
      ['#e0483a', '#2f8fc4', '#3f9d6b'].map((c) => models.dragonfly(c)),
      false,
      { speed: 3.2, near: 7, calm: 3 },
    );
  }

  protected get id(): Thing {
    return 'dragonfly';
  }

  protected settle(b: Bug, home: Home): void {
    this.land(b, this.free(home));
    b.at.copy(b.goal);
    b.yaw = between(-3, 3);
    b.rest = between(2, 7);
  }

  protected startle(who: Visitor, home: Home): void {
    for (const b of this.bugs) {
      const far = this.free(home, (p) => p.distanceTo(who.at));
      this.land(b, far);
    }
  }

  protected move(b: Bug, dt: number, _who: Visitor, home: Home): void {
    // 直直飛過去，快到了才減速
    if (this.fly(b, dt, 6.5, 7) > 0.03) return;
    b.at.copy(b.goal);
    b.v.setScalar(0);
    b.rest -= dt;
    if (b.rest <= 0) this.land(b, this.free(home));
  }

  protected override pose(b: Bug, still: boolean, who: Visitor): void {
    super.pose(b, still, who);
    const flying = b.v.lengthSq() > 0.05;
    this.flap(b, flying ? Math.sin(this.t * 60 + b.phase) * 0.35 : -0.1);
    // 停著的時候偶爾歪一下頭
    if (!flying && !still) b.model.root.rotation.x = Math.max(0, Math.sin(this.t + b.phase) - 0.9);
  }

  private land(b: Bug, perch: Vector3): void {
    b.goal.copy(perch);
    b.goal.y += 0.04;
    b.rest = between(3.5, 7);
  }

  /** 沒有別隻佔著的草尖：隨便挑一個，或挑 score 最高的 */
  private free(home: Home, score?: (p: Vector3) => number): Vector3 {
    const open = home.perches.filter((p) => this.bugs.every((b) => b.goal.distanceTo(p) > 0.4));
    if (!open.length) return pickOne(home.perches);
    if (!score) return pickOne(open);
    return open.reduce((best, p) => (score(p) > score(best) ? p : best));
  }
}

const AWAY = new Vector3();
