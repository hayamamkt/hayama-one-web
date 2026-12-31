/**
 * 噗溜的嗓音：一聲「噗溜」（pū liū），用算的，不是錄音，也不用下載音檔。
 *
 * 做法跟人講話一樣：聲帶（一串脈衝）和氣音（雜音）當聲源，依序穿過四個共鳴（嘴巴的形狀）。
 * SHAPES 就是嘴型表：閉嘴爆開的ㄆ、嘟嘴的ㄨ、舌頭頂一下的ㄌ、咧嘴的ㄧ、再收圓的ㄡ，中間滑過去。
 * 共鳴比大人高兩成多（嘴巴小），音調也高，聽起來就是一小團東西在講話。
 */
interface Shape {
  /** 第幾秒 */
  at: number;
  /** 音高（Hz） */
  pitch: number;
  /** 聲帶、氣音多大聲（0～1） */
  voice: number;
  breath: number;
  /** 嘴唇噴出來的氣（不經過嘴巴裡的共鳴） */
  puff: number;
  /** 前三個共鳴（Hz，大人的嘴巴；算的時候乘上 SMALL） */
  mouth: readonly [number, number, number];
}

export const VOICE_RATE = 24000;
/** 整聲比嘴型表的音高再高幾倍 */
const HIGH = 1.4;
/** 嘴巴小，共鳴高多少 */
const SMALL = 1.23;
/** 第四個共鳴、四個共鳴各多寬（Hz） */
const F4 = 3800;
const WIDTH = [70, 90, 150, 250] as const;
/** 一個脈衝裡聲帶打開的比例 */
const OPEN = 0.57;
/** 高音加亮多少（0～1），手機的小喇叭才聽得清楚 */
const BRIGHT = 0.7;

/** 雜音的種子：固定，每次的ㄆ才一樣清楚 */
const SEED = 5150;
/** 噴氣多大聲 */
const PUFF = 0.12;

const SHAPES: readonly Shape[] = [
  // ㄆ：嘴唇爆開，短短一口氣
  { at: 0, pitch: 240, voice: 0, breath: 0, puff: 0, mouth: [300, 585, 2200] },
  { at: 0.001, pitch: 240, voice: 0, breath: 0.5, puff: 2.1, mouth: [300, 585, 2200] },
  { at: 0.006, pitch: 240, voice: 0, breath: 0.5, puff: 1.7, mouth: [310, 595, 2250] },
  { at: 0.011, pitch: 240, voice: 0, breath: 0.5, puff: 0.2, mouth: [315, 605, 2250] },
  { at: 0.045, pitch: 240, voice: 0, breath: 0.3, puff: 0.1, mouth: [320, 645, 2300] },
  // ㄨ：嘟嘴
  { at: 0.055, pitch: 244, voice: 0.8, breath: 0.05, puff: 0.02, mouth: [320, 645, 2300] },
  { at: 0.115, pitch: 250, voice: 1, breath: 0.01, puff: 0, mouth: [320, 645, 2300] },
  { at: 0.22, pitch: 250, voice: 0.95, breath: 0.01, puff: 0, mouth: [320, 705, 2350] },
  // ㄌ：舌頭點一下上顎就放開
  { at: 0.24, pitch: 248, voice: 0.47, breath: 0, puff: 0, mouth: [355, 1200, 2850] },
  { at: 0.291, pitch: 254, voice: 0.47, breath: 0, puff: 0, mouth: [355, 1350, 2900] },
  // ㄧ：咧嘴
  { at: 0.303, pitch: 264, voice: 0.95, breath: 0.01, puff: 0, mouth: [320, 1950, 2850] },
  { at: 0.365, pitch: 287, voice: 1, breath: 0.01, puff: 0, mouth: [310, 2150, 2850] },
  // ㄡ：收圓，音高一路往上飄，像在問你
  { at: 0.475, pitch: 336, voice: 1, breath: 0.01, puff: 0, mouth: [480, 1015, 2350] },
  { at: 0.565, pitch: 374, voice: 0.95, breath: 0.02, puff: 0, mouth: [425, 845, 2300] },
  { at: 0.685, pitch: 413, voice: 0.6, breath: 0.03, puff: 0, mouth: [368, 750, 2300] },
  { at: 0.765, pitch: 420, voice: 0, breath: 0, puff: 0, mouth: [368, 750, 2300] },
];

/** 算出一聲「噗溜」的波形（-1～1，VOICE_RATE）。lift 是音高幾倍，每次換一點才不會像按鈴 */
export function puliuVoice(lift = 1): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(SHAPES[SHAPES.length - 1].at * VOICE_RATE));
  const mouth = WIDTH.map(() => new Resonator());
  let k = 0;
  let phase = 0;
  let last = 0;
  let lastAir = 0;
  let peak = 0;
  let seed = SEED;
  for (let i = 0; i < out.length; i++) {
    const t = i / VOICE_RATE;
    while (t >= SHAPES[k + 1].at) k++;
    const [a, b] = [SHAPES[k], SHAPES[k + 1]];
    const f = (t - a.at) / (b.at - a.at);
    const mix = (x: number, y: number) => x + (y - x) * f;
    if (i % 24 === 0) {
      // 一毫秒換一次嘴型就夠順了
      const s = f * f * (3 - 2 * f);
      mouth.forEach((r, n) => {
        const hz = n < 3 ? a.mouth[n] + (b.mouth[n] - a.mouth[n]) * s : F4;
        r.tune(hz * SMALL, WIDTH[n]);
      });
    }
    const wobble = 1 + 0.006 * Math.sin(t * 38);
    phase = (phase + (mix(a.pitch, b.pitch) * HIGH * lift * wobble) / VOICE_RATE) % 1;
    // 聲帶：慢慢打開、很快關上；關上那一下最響
    const x = phase / OPEN;
    const flow = x < 1 ? x * x * (1 - x) * 6.75 : 0;
    seed = (seed * 16807) % 2147483647;
    const noise = (seed / 2147483647) * 2 - 1;
    let y = flow * mix(a.voice, b.voice) + noise * mix(a.breath, b.breath) * 0.22;
    for (const r of mouth) y = r.pass(y);
    const air = y - last; // 聲音離開嘴巴：低音弱一點
    out[i] = air - BRIGHT * lastAir + noise * mix(a.puff, b.puff) * PUFF;
    [last, lastAir] = [y, air];
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return out;
}

/** 一個共鳴：把 hz 附近的聲音放大 */
class Resonator {
  private a = 0;
  private b = 0;
  private c = 0;
  private y1 = 0;
  private y2 = 0;

  tune(hz: number, width: number): void {
    this.c = -Math.exp((-2 * Math.PI * width) / VOICE_RATE);
    this.b =
      2 * Math.exp((-Math.PI * width) / VOICE_RATE) * Math.cos((2 * Math.PI * hz) / VOICE_RATE);
    this.a = 1 - this.b - this.c;
  }

  pass(x: number): number {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    return (this.y1 = y);
  }
}
