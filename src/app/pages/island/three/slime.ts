import type { Object3D } from 'three';
import { loadMob } from './mob-loader';

/**
 * 繞著廣場外圍散步的史萊姆（模型的約定見 mob-loader.ts）。Face* 節點是表情。
 * 路線是 island.json 的 slimeWalk（Blender 腳本算好的閉合曲線，沿途不種樹、不放路燈）。
 * 戳牠一下會彈起來（模型有 FaceHurt 的話，也會露出受傷的臉）。
 */
type XZ = [number, number];

const SCALE = 0.6;
const GROUND = 1.1;
/** 每秒走多遠 */
const SPEED = 0.75;
const POKE_TIME = 0.9;

export class Slime {
  private pokedAt = -Infinity;
  private hurt = false;

  /** 路線上每一點離起點多遠（沿著路走），最後一個是繞一圈的長度 */
  private readonly along: number[];

  private constructor(
    readonly root: Object3D,
    private readonly faces: { normal?: Object3D; hurt?: Object3D },
    private readonly walk: XZ[],
  ) {
    this.along = [0];
    walk.forEach(([x, z], i) => {
      const [nx, nz] = walk[(i + 1) % walk.length];
      this.along.push(this.along[i] + Math.hypot(nx - x, nz - z));
    });
  }

  static async load(walk: XZ[]): Promise<Slime> {
    const root = await loadMob('slime');
    root.scale.setScalar(SCALE);
    const slime = new Slime(
      root,
      { normal: root.getObjectByName('FaceNormal'), hurt: root.getObjectByName('FaceHurt') },
      walk,
    );
    slime.setHurt(false);
    slime.update(0, false);
    return slime;
  }

  /** 這個物件是不是史萊姆身上的一部分（點選用） */
  owns(obj: Object3D | null): boolean {
    for (let o = obj; o; o = o.parent) if (o === this.root) return true;
    return false;
  }

  poke(t: number): void {
    this.pokedAt = t;
  }

  /** 每一格呼叫。回傳 true 表示外觀變了、需要重畫（給關掉動畫時用） */
  update(t: number, animate: boolean): boolean {
    const k = (t - this.pokedAt) / POKE_TIME;
    const poked = k >= 0 && k < 1;
    const changed = poked !== this.hurt;
    this.setHurt(poked);

    if (!animate) {
      // 不動：站在路線上最靠近鏡頭的地方，看著鏡頭
      const front = this.walk.reduce((a, b) => (b[1] > a[1] ? b : a));
      this.root.position.set(front[0], GROUND, front[1]);
      this.root.rotation.y = 0;
      return changed;
    }

    // 沿著路線散步，一跳一跳，步伐時快時慢。被戳的時候跳高一點、轉過來看鏡頭
    const dist = (t + 2.2 * Math.sin(t * 0.21)) * SPEED;
    const [x, z, heading] = this.at(dist);
    const hop = poked ? Math.sin(Math.PI * k) * 2.4 : Math.abs(Math.sin(t * 3.2));
    this.root.position.set(x, GROUND + hop * 0.3, z);
    this.root.rotation.y = poked ? 0 : heading;
    const squash = poked ? 0 : 1 - hop;
    this.root.scale.set(
      SCALE * (1 + squash * 0.12),
      SCALE * (0.88 + (1 - squash) * 0.16),
      SCALE * (1 + squash * 0.12),
    );
    return changed;
  }

  /** 沿著路線走了 dist 之後的位置與面向 */
  private at(dist: number): [number, number, number] {
    const total = this.along[this.along.length - 1];
    const d = ((dist % total) + total) % total;
    let i = this.along.findIndex((v) => v > d) - 1;
    if (i < 0) i = this.walk.length - 1;
    const [ax, az] = this.walk[i];
    const [bx, bz] = this.walk[(i + 1) % this.walk.length];
    const f = (d - this.along[i]) / (this.along[i + 1] - this.along[i] || 1);
    return [ax + (bx - ax) * f, az + (bz - az) * f, Math.atan2(bx - ax, bz - az)];
  }

  private setHurt(hurt: boolean): void {
    this.hurt = hurt;
    if (this.faces.normal) this.faces.normal.visible = !hurt;
    if (this.faces.hurt) this.faces.hurt.visible = hurt;
  }
}
