/**
 * 晚上：city pop，C 大調。經典的 Fmaj7 → E7 → Am7 進行，
 * 切分的 slap 貝斯、電鋼琴、弦樂墊、乾淨的四拍鼓，主旋律帶著回音。
 * 主旋律是固定的（這首歌的招牌），四段一輪：主旋律、主旋律、即興、只留伴奏。
 */
import { Changes, Motif, Note, chordAt, motif, play } from './melody';
import { Song } from './song';
import { Bus, Synth } from './synth';
import { chord, rng } from './theory';

const CHANGES: Changes = {
  steps: 16, // 十六分音符
  bars: [
    ['Fmaj7'],
    ['E7'],
    ['Am7'],
    ['Gm7', 'C7'],
    ['Fmaj7'],
    ['E7'],
    ['Am7', 'D7'],
    ['Dm7', 'G7sus'],
  ].map((bar) => bar.map(chord)),
};

const LEAD_RANGE = [64, 84] as const;
const HOOK_SEED = 1983;

// 一小節的節奏型（十六分音符格），city pop 愛用切分
const CELLS = [
  [[0, 3], [3, 3], [6, 2], [8, 4], [14, 2]],
  [[2, 2], [4, 2], [6, 4], [10, 2], [12, 4]],
  [[0, 2], [2, 2], [4, 3], [7, 3], [10, 6]],
  [[0, 6], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]],
  [[3, 3], [6, 2], [8, 3], [11, 5]],
] as const;
const LONG = [[[0, 12]], [[0, 4], [4, 10]]] as const;

/** 貝斯：[第幾格, 移幾個半音, 長幾格]；12 是高八度，7 是五度 */
const BASS = [
  [0, 0, 3],
  [3, 12, 1],
  [4, 0, 2],
  [6, 0, 1],
  [7, 12, 1],
  [8, 0, 3],
  [10, 12, 1],
  [11, 0, 1],
  [12, 0, 2],
  [14, 7, 1],
  [15, 12, 1],
] as const;

export class CityPop implements Song {
  readonly bpm = 104;
  private readonly band: Bus;
  private readonly lead: Bus;
  private readonly hook = compose(rng(HOOK_SEED));
  private loop = -1;
  private melody: Note[][] = [];

  constructor(
    private readonly synth: Synth,
    out: AudioNode,
  ) {
    this.band = synth.bus(out, { reverb: 0.18 });
    this.lead = synth.bus(out, { reverb: 0.3, echo: { time: (60 / this.bpm) * 0.75, feedback: 0.32, mix: 0.35 } });
  }

  bar(index: number, t: number): void {
    const step = (60 / this.bpm) / 4;
    const at = (s: number) => t + s * step;
    const bar = index % CHANGES.bars.length;
    const loop = Math.floor(index / CHANGES.bars.length);
    if (loop !== this.loop) {
      this.loop = loop;
      const part = loop % 4;
      this.melody = part < 2 ? this.hook : part === 2 ? compose(rng(loop * 7907)) : [];
    }
    this.drums(bar, at);
    this.bass(bar, at, step);
    this.keys(bar, at, step);
    for (const n of this.melody[bar] ?? []) {
      this.synth.lead(this.lead, at(n.step), n.midi, n.len * step * 0.92, n.vel);
    }
  }

  private drums(bar: number, at: (s: number) => number): void {
    const { synth, band } = this;
    for (const s of [0, 8, 10]) synth.kick(band, at(s), s === 0 ? 0.95 : 0.8);
    synth.snare(band, at(4));
    synth.snare(band, at(12));
    for (let s = 0; s < 16; s++) {
      if (s === 14) synth.hat(band, at(s), 0.55, true);
      else if (s % 2 === 0) synth.hat(band, at(s), s % 4 === 0 ? 0.5 : 0.65);
      else if (s % 4 === 3) synth.hat(band, at(s), 0.25);
    }
    // 每四小節來一段小鼓過門
    if (bar % 4 === 3) for (const [s, v] of [[13, 0.35], [14, 0.5], [15, 0.7]]) synth.snare(band, at(s), v);
  }

  private bass(bar: number, at: (s: number) => number, step: number): void {
    for (const [s, shift, len] of BASS) {
      const ch = chordAt(CHANGES, bar, s);
      // 根音高八度（E2 起算）：筆電、手機喇叭才聽得到
      this.synth.slapBass(this.band, at(s), ch.root + 12 + shift, len * step * 0.9, shift === 12 ? 0.9 : 0.75);
    }
  }

  /** 電鋼琴切分的和弦，加上墊在底下的弦樂 */
  private keys(bar: number, at: (s: number) => number, step: number): void {
    const chords = CHANGES.bars[bar];
    const half = 16 / chords.length;
    chords.forEach((ch, i) => {
      const hits = chords.length === 1 ? [[0, 3], [6, 2], [10, 4]] : [[0, 3], [6, 2]];
      for (const [s, len] of hits) this.synth.epiano(this.band, at(i * half + s), ch.voicing, len * step, 0.55);
      this.synth.pad(this.band, at(i * half), ch.voicing.map((n) => n + 12), half * step, 0.6);
    });
  }
}

/** 8 小節的旋律：A（1–2）B（3–4）A 換和弦（5–6）收尾（7–8） */
function compose(r: () => number): Note[][] {
  const a: Motif = motif(r, CELLS, 2);
  const first = play(a, CHANGES, 0, 72, LEAD_RANGE);
  const b = play(motif(r, CELLS, 2), CHANGES, 2, first.last, LEAD_RANGE);
  const again = play(a, CHANGES, 4, 74, LEAD_RANGE);
  const run = play(motif(r, CELLS, 1, [-1, -1, -2, 1]), CHANGES, 6, again.last, LEAD_RANGE);
  const end = play(motif(r, LONG, 1, [0, -1]), CHANGES, 7, run.last, LEAD_RANGE);
  return [...first.bars, ...b.bars, ...again.bars, run.bars[0], end.bars[0]];
}
