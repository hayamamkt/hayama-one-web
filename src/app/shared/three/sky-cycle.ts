import { Color, MathUtils, Vector3 } from 'three';
import { type Hour, HOURS } from '../../core/site/daylight';

/** 天色正在從 a 變成 b，變了 k（0～1）；停著的時候 a 和 b 一樣 */
export interface Blend {
  readonly a: Hour;
  readonly b: Hour;
  readonly k: number;
}

/** 每種天色各有一份的設定 */
export type PerHour<T> = Readonly<Record<Hour, T>>;

/** 換一段天色（例如白天到夕陽）要幾秒；白天到夜晚是兩段 */
const STEP_TIME = 6.5;

/**
 * 天色的變化。四種天色排成一圈：日出 → 白天 → 夕陽 → 夜晚 → 日出。
 * 隔壁的直接變過去，往回也可以；對面的往前走，所以白天換夜晚會先經過夕陽，夜晚換白天會先經過日出
 */
export class SkyCycle {
  private a: Hour = 'day';
  private b: Hour = 'day';
  private t = 0;
  private goal: Hour = 'day';

  /** 現在的樣子：起步和停下來都慢慢的，經過夕陽、日出時會多停一下 */
  get now(): Blend {
    return { a: this.a, b: this.b, k: MathUtils.smoothstep(this.t, 0, 1) };
  }

  /** 現在比較像哪一種 */
  get hour(): Hour {
    return this.t < 0.5 ? this.a : this.b;
  }

  /** 換天色；instant 是不演，直接換好 */
  set(goal: Hour, instant = false): void {
    this.goal = goal;
    if (instant) {
      this.a = this.b = goal;
      this.t = 0;
    } else if (
      this.a !== this.b &&
      apart(this.a, goal) + this.t < apart(this.b, goal) + 1 - this.t
    ) {
      // 變到一半又反悔，回頭比較近：原路退回去
      [this.a, this.b, this.t] = [this.b, this.a, 1 - this.t];
    }
  }

  /** 每一格：往目標走一點，回傳有沒有變 */
  update(dt: number): boolean {
    if (this.a === this.b) {
      if (this.a === this.goal) return false;
      this.b = next(this.a, this.goal);
    }
    this.t += dt / STEP_TIME;
    if (this.t >= 1) {
      this.a = this.b;
      this.t = 0;
      // 還沒到就馬上接下一段。日出換夕陽只是路過白天，停下來會讓燈白白關掉又打開
      if (this.a !== this.goal) this.b = next(this.a, this.goal);
    }
    return true;
  }
}

/** 在圈圈上往前走幾步 */
const ahead = (from: Hour, to: Hour) => (HOURS.indexOf(to) - HOURS.indexOf(from) + 4) % 4;
const apart = (x: Hour, y: Hour) => Math.min(ahead(x, y), ahead(y, x));
const next = (from: Hour, to: Hour): Hour =>
  HOURS[(HOURS.indexOf(from) + (ahead(from, to) === 3 ? 3 : 1)) % 4];

// ---------------------------------------------------------------- 調色

export const mixNumber = (m: Blend, of: PerHour<number>): number =>
  MathUtils.lerp(of[m.a], of[m.b], m.k);

const other = new Color();
export const mixColor = (out: Color, m: Blend, a: string, b: string): Color =>
  out.set(a).lerp(other.set(b), m.k);

/** 燈開幾成（路燈、窗戶、霓虹、車燈、燈籠）：傍晚就點起來，清晨快熄了 */
const LIT: PerHour<number> = { day: 0, dusk: 0.6, night: 1, dawn: 0.25 };
export const litOf = (m: Blend): number => mixNumber(m, LIT);
/** 燈一盞一盞亮：第 i 盞輪到的時候（0～1，跟 litOf 比）。前後兩盞隔得遠，才不會像跑馬燈 */
export const turnOf = (i: number): number => ((i * 0.618034) % 1) * (1 - TURN_FADE);
/** 每盞從暗到亮佔多少 */
export const TURN_FADE = 0.08;
/** 第 i 盞現在多亮（0～1） */
export const turnedOn = (i: number, lit: number): number =>
  MathUtils.smoothstep(lit, turnOf(i), turnOf(i) + TURN_FADE);
/** 場景裡要不要有燈（完全的白天連算都不用算） */
export const needsLamps = (m: Blend): boolean => m.a !== 'day' || m.b !== 'day';

// ---------------------------------------------------------------- 太陽和月亮

/** 仰角、方位（度；0 是北邊，也就是 -z，90 是東邊）換成方向 */
function toward(elevation: number, azimuth: number): Vector3 {
  const [e, a] = [elevation, azimuth].map(MathUtils.degToRad);
  return new Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a));
}

/** 白天的太陽 */
export const SUN = new Vector3(-16, 30, 14).normalize();
/**
 * 晚上月亮的方向（從海面往月亮）：掛在島的後面，月光才會從畫面上方一路灑過來。
 * 首頁晚上的平行光也要擺在這個方向，影子才會跟海上的月光對得起來
 */
export const MOON = new Vector3(0.15, 0.55, -1).normalize();
/** 夕陽從西邊下去、日出從東邊上來，都偏北一點：首頁的鏡頭朝北，光才會從畫面後面斜斜照過來 */
const WEST = 292;
const EAST = 68;
/** 看得到的太陽貼著海面；照在島上的光抬高一點，影子才不會長到整座島都是暗的 */
const DISC_UP = 5;
const DISC_DOWN = -12;
const LIGHT_UP = 28;

/** 平行光的方向；晚上是月光 */
const BEAM: PerHour<Vector3> = {
  day: SUN,
  dusk: toward(LIGHT_UP, WEST),
  night: MOON,
  dawn: toward(LIGHT_UP, EAST),
};
/** 海面反射的那顆光 */
const SHINE: PerHour<Vector3> = {
  day: SUN,
  dusk: toward(DISC_UP, WEST),
  night: MOON,
  dawn: toward(DISC_UP, EAST),
};

/**
 * 光從哪裡來。太陽換月亮（或反過來）不能從天上飛過去：太陽先暗到 0，換了方向月亮才亮起來，
 * dim 就是這段的明暗，平常是 1
 */
function lightFrom(m: Blend, of: PerHour<Vector3>): { dir: Vector3; dim: number } {
  if (m.a !== m.b && (m.a === 'night' || m.b === 'night'))
    return { dir: of[m.k < 0.5 ? m.a : m.b].clone(), dim: Math.abs(1 - 2 * m.k) };
  return { dir: of[m.a].clone().lerp(of[m.b], m.k).normalize(), dim: 1 };
}
export const beamFrom = (m: Blend, moon = MOON) => lightFrom(m, { ...BEAM, night: moon });
export const shineFrom = (m: Blend) => lightFrom(m, SHINE);

/** 天上看得到的太陽在哪：傍晚沉到海面下，清晨從海面下升起來 */
export function sunDisc(m: Blend): Vector3 {
  if (m.a === m.b) return SHINE[m.a].clone();
  if (m.a !== 'night' && m.b !== 'night') return shineFrom(m).dir;
  const [side, sunk] = m.a === 'night' ? [m.b, 1 - m.k] : [m.a, m.k];
  return toward(MathUtils.lerp(DISC_UP, DISC_DOWN, sunk), side === 'dusk' ? WEST : EAST);
}
