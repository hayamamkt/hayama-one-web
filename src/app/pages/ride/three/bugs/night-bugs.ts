import { MathUtils, Matrix4, type Mesh, type MeshBasicMaterial, Vector3 } from 'three';
import type { Thing } from '../../../../core/site/photo-score';
import type { BarkSpot, Home } from './bug-homes';
import type { BugModels } from './bug-models';
import { between, type Bug, type BugCandidate, spread, Swarm, type Visitor } from './swarm';

const SWARM = 9;
/** 一閃的節奏（秒）：多久一輪、亮多久、變亮變暗各要多久 */
const BLINK = 3.4;
const SHINE = 1.3;
const FADE = 0.45;
/** 亮到幾成，拍照時才算亮著（照片上看得出光暈） */
const LIT = 0.3;

/** 螢火蟲在第 t 秒有多亮（0～1）：一整群同一個節奏，亮一下、暗一陣子 */
export function shine(t: number): number {
  const p = t % BLINK;
  return (
    MathUtils.smoothstep(p, 0, FADE) * (1 - MathUtils.smoothstep(p, FADE + SHINE, 2 * FADE + SHINE))
  );
}

/** 螢火蟲：晚上在河邊和樹下慢慢飄，一起一閃一閃。嚇到了就把燈關掉 */
export class Fireflies extends Swarm {
  private readonly halos: Mesh[];
  private readonly glow: MeshBasicMaterial;
  private light = 0;

  constructor(homes: readonly Home[], models: BugModels) {
    const list = Array.from({ length: SWARM }, () => models.firefly());
    super(homes, list, true, { speed: 4, near: 7, calm: 5 });
    this.glow = models.glow;
    this.halos = list.map((m) => m.halo);
    this.root.add(...this.halos);
  }

  override update(dt: number, who: Visitor, night: boolean, still: boolean): void {
    super.update(dt, who, night, still);
    const want = still ? 1 : this.scared > 0 ? 0 : shine(this.t);
    // 被嚇到就慢慢暗掉，不會啪一聲全黑
    this.light = still ? 1 : MathUtils.clamp(want, this.light - dt * 4, this.light + dt * 4);
    this.glow.opacity = this.light;
  }

  protected get id(): Thing {
    return 'firefly';
  }

  /** 亮著的時候連光暈一起量，暗的時候只剩小小的身體 */
  override candidates(): BugCandidate[] {
    const lit = this.light > LIT;
    return super
      .candidates()
      .map((c, i) => ({ ...c, lit, parts: lit ? [...c.parts, this.halos[i]!] : c.parts }));
  }

  protected settle(b: Bug, home: Home): void {
    this.drift(b, home);
    b.at.copy(b.goal);
  }

  protected startle(): void {
    // 燈關掉就好，不用飛走
  }

  protected move(b: Bug, dt: number, _who: Visitor, home: Home): void {
    if (this.fly(b, dt, 0.45, 1.2) < 0.2) this.drift(b, home);
  }

  protected override pose(b: Bug, still: boolean, who: Visitor): void {
    super.pose(b, still, who);
    const { root } = b.model;
    root.position.y += Math.sin(this.t * 1.4 + b.phase) * 0.08;
    const halo = this.halos[this.bugs.indexOf(b)]!;
    halo.position.copy(root.position);
    halo.lookAt(who.eye);
    halo.translateZ(0.09); // 光暈蓋在身體前面，亮的時候才是一團光
    halo.scale.copy(root.scale);
    halo.visible = this.light > 0.02;
  }

  private drift(b: Bug, home: Home): void {
    const a = between(0, Math.PI * 2);
    const r = between(0.7, 2.6);
    b.goal.set(
      home.at.x + Math.sin(a) * r,
      home.at.y + between(0.6, 1.9),
      home.at.z + Math.cos(a) * r,
    );
  }
}

/** 獨角仙：全島只有一隻，晚上趴在路邊的樹幹上。太快衝過去牠會飛走，過一陣子才爬回來 */
export class Beetle extends Swarm {
  private readonly upright = new Matrix4();
  private readonly spot: BarkSpot;
  private away = 0;

  constructor(spot: BarkSpot, models: BugModels) {
    super([spot], [models.beetle()], true, { speed: 5.8, near: 5, calm: 12 });
    this.spot = spot;
    // 肚子貼著樹皮（模型的 +y 朝外），頭朝上
    const up = UP.clone().addScaledVector(spot.normal, -spot.normal.y).normalize();
    this.upright.makeBasis(spot.normal.clone().cross(up), spot.normal, up);
  }

  protected get id(): Thing {
    return 'beetle';
  }

  protected override get hiding(): boolean {
    return this.away > 3;
  }

  protected override sizeOf(): number {
    return this.hiding ? 0 : 1;
  }

  protected settle(b: Bug): void {
    this.away = 0;
    b.goal.copy(this.spot.at).addScaledVector(this.spot.normal, 0.03);
    b.at.copy(b.goal);
  }

  protected startle(): void {
    const b = this.bugs[0]!;
    b.goal.addScaledVector(this.spot.normal, 4);
    b.goal.y += 9;
    b.goal.x += spread(3);
    b.goal.z += spread(3);
  }

  protected move(b: Bug, dt: number, _who: Visitor, home: Home): void {
    if (this.scared > 0) {
      this.away += dt;
      this.fly(b, dt, 4, 2);
    } else if (this.away) this.settle(b);
  }

  protected override pose(b: Bug, still: boolean, who: Visitor): void {
    super.pose(b, still, who);
    if (this.away) return;
    b.model.root.quaternion.setFromRotationMatrix(this.upright);
    if (!still) b.model.root.rotateY(Math.sin(this.t * 0.8) * 0.05);
  }
}

const UP = new Vector3(0, 1, 0);
