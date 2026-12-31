import type { AnimationClip, Group, Object3D, Vector3 } from 'three';
import type { DragonSound } from './dragon-sound';

export interface DragonDayOptions {
  /** 塔頂、窩的空物件（龍的腳底），要先放進場景 */
  perch: Object3D;
  nest: Object3D;
  /** 繞島的圓心、半徑、高度 */
  center?: Vector3;
  /** [東西, 南北] 就是橢圓 */
  radius?: number | readonly [number, number];
  height?: number;
  /** 固定往哪邊繞（1 或 -1）；不給就看起飛的方向 */
  turn?: number;
  /** 從塔的哪個方向飛回來（水平的單位向量）；不給就是塔的正後方 */
  approach?: Vector3;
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
  /** 吃過巨大魚，飽幾秒才再去抓魚；不給就飽到睡一覺 */
  digest?: number;
  /** 吃完丟骨頭：bone 已經放進場景，clink 出落地的聲音；不給就掉下去不見 */
  onToss?: (bone: Object3D, clink: (at: Vector3, k: number) => void) => void;
  isNight?: () => boolean;
  sound?: Pick<DragonSound, 'play'>;
}

export type DragonErrand = 'loop' | 'hunt' | 'small' | 'big' | 'huge' | 'win' | 'lose';

/** 龍的一天（六夏專案交接的程式，這邊加了 pose、doing、snore、onToss、digest；要改動作去那邊改） */
export class DragonDay {
  constructor(gltf: { scene: Group; animations: AnimationClip[] }, options: DragonDayOptions);
  readonly root: Group;
  /** 正在抓哪種魚（沒在抓魚是 null）；巨大魚逃走之後是 'lost' */
  readonly job: 'small' | 'big' | 'huge' | 'lost' | null;
  update(dt: number): void;
  /** 不動的龍：白天蹲塔上，晚上睡窩裡 */
  pose(night: boolean): void;
  /** 今天吃過巨大魚，睡一覺之前不去抓魚 */
  readonly full: boolean;
  /** 現在在做什麼：蹲塔上、睡覺、在塔上吃東西或嘆氣、在飛 */
  readonly doing: 'perch' | 'sleep' | 'busy' | 'fly';
  /** 蹲在塔上時，馬上去做這件事（null 是算了）；now 是抓魚前不演肚子餓，直接起飛 */
  ask(what: DragonErrand | null, now?: boolean): void;
  /** 睡著被點到：翻身、打呼，不會醒 */
  snore(): void;
}
