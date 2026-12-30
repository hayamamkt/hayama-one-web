import { Euler, MathUtils, Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { SigirollTower } from './sigiroll-tower';

/** 鏡頭的位置、方向、視角 */
export interface CameraPose {
  position: Vector3;
  quaternion: Quaternion;
  fov: number;
}

export const poseOf = (camera: PerspectiveCamera): CameraPose => ({
  position: camera.position.clone(),
  quaternion: camera.quaternion.clone(),
  fov: camera.fov,
});

/** 飛過去、飛回來各幾秒 */
const JOIN = 2;
const LEAVE = 1.8;
/** 跟在龍後面多遠（龍的身高的倍數）、從多高看下去（弧度）；拖曳時的上下限 */
const BACK = 2.1;
const PITCH = 0.36;
const PITCH_MIN = -0.1;
const PITCH_MAX = 1.15;
/** 慢半拍：鏡頭的位置、方向、看的點追上去的快慢（每秒） */
const LAG = { place: 2.4, yaw: 1.1, look: 5, lift: 3 };
/** 龍停在塔上時繞到旁邊看（弧度），才看得到牠在吃什麼 */
const ASIDE = 1.25;
/** 鏡頭跟著轉彎最快多快（弧度／秒）：龍降落時會原地轉身，跟太快會暈 */
const SWING = 0.7;
/** 往前多遠先看有沒有山（秒），早一點開始拉高 */
const AHEAD = 0.7;
/** 不管怎樣都不低於「最低高度」減這麼多 */
const SLACK = 1.2;
const DRAG = 0.005;

/**
 * 跟著龍飛的鏡頭：慢半拍跟在龍後面，永遠保持水平，不跟著龍側翻，免得暈。
 * 拖曳可以繞著龍看；山、樹、建築擋到就往上拉（SkyFloor）。
 * 開始時從原本的畫面飛過去，下車（leave）再飛回指定的地方。首頁的島和騎車頁共用
 */
export class DragonFollow {
  private readonly from: CameraPose;
  private to: CameraPose | null = null;
  private k = 0;
  private yaw: number;
  private side = 0;
  private aside = 0;
  private lift = 0;
  private readonly orbit = { yaw: 0, pitch: PITCH, zoom: 1 };
  private readonly at = new Vector3();
  private readonly look = new Vector3();
  private readonly quat = new Quaternion();
  private readonly heart = new Vector3();
  private readonly last = new Vector3();
  private readonly speed = new Vector3();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly tower: SigirollTower,
    /** 跟飛時的視角（上下，度） */
    private readonly fov: number,
  ) {
    this.from = poseOf(camera);
    this.yaw = tower.pose.yaw;
    tower.heart(this.heart);
    this.last.copy(this.heart);
    this.look.copy(this.heart);
    this.at.copy(this.wanted());
  }

  /** 龍現在多快（公尺／秒） */
  get velocity(): number {
    return this.speed.length();
  }

  /** 正在飛回原本的地方 */
  get leaving(): boolean {
    return !!this.to;
  }

  /** 飛到龍旁邊了（可以拍照） */
  get aboard(): boolean {
    return !this.to && this.k >= 1;
  }

  /** 鏡頭看著哪裡（草、影子跟著它） */
  get target(): Vector3 {
    return this.look;
  }

  /** 拖曳：繞著龍看（dx、dy 是 px） */
  drag(dx: number, dy: number): void {
    this.orbit.yaw -= dx * DRAG;
    this.orbit.pitch = MathUtils.clamp(this.orbit.pitch + dy * DRAG, PITCH_MIN, PITCH_MAX);
  }

  /** 滾輪：靠近（正）、拉遠（負） */
  zoom(step: number): void {
    this.orbit.zoom = MathUtils.clamp(this.orbit.zoom * (1 - step * 0.08), 0.6, 1.8);
  }

  /** 下車：從現在的畫面飛回 to */
  leave(to: CameraPose): void {
    if (this.to) return;
    Object.assign(this.from, poseOf(this.camera));
    this.to = to;
    this.k = 0;
  }

  /** 每一格，龍動完之後呼叫。回到 leave 指定的地方時回傳 true */
  update(dt: number): boolean {
    this.k = Math.min(1, this.k + dt / (this.to ? LEAVE : JOIN));
    const e = MathUtils.smootherstep(this.k, 0, 1);
    if (this.to) {
      const { from, to } = this;
      this.camera.position.lerpVectors(from.position, to.position, e);
      this.keepUp(this.camera.position, 1 - MathUtils.smoothstep(this.k, 0.55, 1));
      this.camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, e);
      this.setFov(MathUtils.lerp(from.fov, to.fov, e));
      return this.k >= 1;
    }
    this.chase(dt);
    if (this.k >= 1) {
      this.camera.position.copy(this.at);
      this.camera.quaternion.copy(this.quat);
    } else {
      this.camera.position.lerpVectors(this.from.position, this.at, e);
      this.keepUp(this.camera.position, MathUtils.smoothstep(this.k, 0, 0.45));
      this.camera.quaternion.slerpQuaternions(this.from.quaternion, this.quat, e);
    }
    this.setFov(MathUtils.lerp(this.from.fov, this.fov, e));
    return false;
  }

  /** 拍照：站在跟拍的位置轉頭看，yaw、pitch 是比正對著龍多轉多少（弧度） */
  turnHead(yaw: number, pitch: number): void {
    HEAD.setFromQuaternion(this.quat, 'YXZ');
    HEAD.set(MathUtils.clamp(HEAD.x + pitch, -1.5, 1.5), HEAD.y + yaw, 0);
    this.camera.quaternion.setFromEuler(HEAD);
  }

  private chase(dt: number): void {
    this.tower.heart(this.heart);
    if (dt > 0) this.speed.subVectors(this.heart, this.last).divideScalar(dt);
    this.last.copy(this.heart);
    const { yaw, still } = this.tower.pose;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    // 停好的那一刻決定繞到哪一邊：牠降落時轉過來多少，鏡頭就少繞多少，不要整圈甩過去
    if (!still) this.aside = 0;
    else if (!this.aside) this.aside = turn > 0.1 ? -ASIDE : ASIDE;
    this.side += (this.aside - this.side) * ease(0.8);
    this.yaw += MathUtils.clamp(turn * ease(LAG.yaw), -SWING * dt, SWING * dt);
    this.look.lerp(this.heart, ease(LAG.look));

    // 沒有抬高時的位置慢慢追；要抬多高另外慢慢追，兩個加起來才是鏡頭
    const flat = this.at.setY(this.at.y - this.lift).lerp(this.wanted(), ease(LAG.place));
    const { floor } = this.tower;
    const soon = flat.clone().addScaledVector(this.speed, AHEAD).setY(flat.y);
    const need = Math.max(floor.lift(flat, this.heart), floor.at(soon.x, soon.z) - flat.y, 0);
    this.lift += (need - this.lift) * ease(need > this.lift ? LAG.lift : 1);
    flat.y += this.lift;
    const low = floor.at(flat.x, flat.z) - SLACK;
    if (flat.y < low) {
      this.lift += low - flat.y;
      flat.y = low;
    }
    this.quat.setFromRotationMatrix(MAT.lookAt(flat, this.look, UP));
  }

  /** 跟拍的位置：龍的後上方，加上拖曳轉的角度 */
  private wanted(): Vector3 {
    const { pitch, yaw, zoom } = this.orbit;
    const d = this.tower.pose.height * BACK * zoom;
    const a = this.yaw + this.side + yaw;
    return new Vector3(
      this.heart.x - Math.sin(a) * Math.cos(pitch) * d,
      this.heart.y + Math.sin(pitch) * d,
      this.heart.z - Math.cos(a) * Math.cos(pitch) * d,
    );
  }

  /** 飛過去、飛回來的路上不要穿過山和房子；w 是管多少（靠近地上的終點時放掉） */
  private keepUp(p: Vector3, w: number): void {
    const low = this.tower.floor.at(p.x, p.z);
    if (p.y < low) p.y = MathUtils.lerp(p.y, low, w);
  }

  private setFov(fov: number): void {
    if (Math.abs(this.camera.fov - fov) < 1e-3) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}

const UP = new Vector3(0, 1, 0);
const HEAD = new Euler();
const MAT = new Matrix4();
