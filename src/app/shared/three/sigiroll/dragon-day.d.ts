import type { AnimationClip, Group, Object3D, Vector3 } from 'three';
import type { DragonSound } from './dragon-sound';

export interface DragonDayOptions {
  /** 塔頂、窩的空物件（龍的腳底），要先放進場景 */
  perch: Object3D;
  nest: Object3D;
  /** 繞島的圓心、半徑、高度 */
  center?: Vector3;
  radius?: number;
  height?: number;
  /** 飛多快（每秒幾公尺） */
  speed?: number;
  /** 抓魚的海面位置（y 是水面）：一個、很多個，或每次問一次 */
  sea: Vector3 | Vector3[] | (() => Vector3);
  /** 蹲在塔上休息幾秒 [最少, 最多] */
  rest?: [number, number];
  /** 遇到 [小魚, 大魚, 巨大魚] 的比例 */
  fish?: [number, number, number];
  /** 巨大魚抓得到的機率 */
  win?: number;
  /** 某個位置的地面高度（海上是負的或 0）：龍飛過山時要離地面夠遠 */
  ground?: (x: number, z: number) => number;
  isNight?: () => boolean;
  sound?: Pick<DragonSound, 'play'>;
}

export type DragonErrand = 'loop' | 'hunt' | 'small' | 'big' | 'huge' | 'win' | 'lose';

/** 龍的一天（六夏專案交接的程式，只多了 pose；要改動作去那邊改） */
export class DragonDay {
  constructor(gltf: { scene: Group; animations: AnimationClip[] }, options: DragonDayOptions);
  readonly root: Group;
  /** 正在抓哪種魚（沒在抓魚是 null）；巨大魚逃走之後是 'lost' */
  readonly job: 'small' | 'big' | 'huge' | 'lost' | null;
  update(dt: number): void;
  /** 不動的龍：白天蹲塔上，晚上睡窩裡 */
  pose(night: boolean): void;
  /** 蹲在塔上時，馬上去做這件事 */
  ask(what: DragonErrand): void;
}
