/**
 * 白天：慵懶的搖擺爵士，F 大調。
 * 低音提琴 walking bass、ride 鈸與鼓刷、鋼琴零星按和弦，薩克斯風在上面即興。
 * 每 8 小節一段：主題 → 鋼琴回應 → 主題換和弦再吹一次 → 收尾；同一段吹兩次再換新的即興。
 */
import { Changes, Motif, Note, chordAt, motif, play } from './melody';
import { Song } from './song';
import { Bus, Synth } from './synth';
import { chord, nearest, notesIn, pick, rng } from './theory';

const CHANGES: Changes = {
  steps: 8, // 八分音符
  bars: [
    ['Fmaj7', 'D7b9'],
    ['Gm7', 'C7'],
    ['Am7', 'D7b9'],
    ['Gm7', 'C7'],
    ['Bbmaj7'],
    ['Bbm6', 'Eb7'],
    ['Am7', 'D7b9'],
    ['Gm7', 'C7'],
  ].map((bar) => bar.map(chord)),
};

/** 後半拍的位置：搖擺的八分音符，後一個比較晚出來 */
const SWING = 0.64;
const SAX_RANGE = [55, 77] as const;

// 一小節的節奏型（八分音符格）
const CELLS = [
  [[0, 2], [2, 1], [3, 1], [4, 3]],
  [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 2]],
  [[0, 3], [3, 1], [4, 2], [6, 1], [7, 1]],
  [[2, 2], [4, 1], [5, 1], [6, 2]],
  [[1, 1], [2, 1], [3, 2], [6, 1], [7, 1]],
  [[0, 1], [1, 1], [2, 1], [3, 1], [4, 4]],
] as const;
const LONG = [[[0, 6]], [[0, 2], [2, 5]]] as const;
const DOWN = [-1, -1, -2, -1, 1];

export class Jazz implements Song {
  readonly bpm = 96;
  private readonly band: Bus;
  private readonly sax: Bus;
  private chorus = -1;
  private solo: Note[][] = [];
  private lastBass = 45;

  constructor(
    private readonly synth: Synth,
    out: AudioNode,
  ) {
    this.band = synth.bus(out, { reverb: 0.22 });
    this.sax = synth.bus(out, { reverb: 0.4 });
  }

  bar(index: number, t: number): void {
    const beat = 60 / this.bpm;
    const at = (step: number) => t + (Math.floor(step / 2) + (step % 2 ? SWING : 0)) * beat;
    const bar = index % CHANGES.bars.length;
    const chorus = Math.floor(index / CHANGES.bars.length);
    if (chorus !== this.chorus) {
      this.chorus = chorus;
      this.solo = compose(Math.floor(chorus / 2));
    }
    const r = rng(index * 7919);
    this.drums(r, at, beat);
    this.bass(bar, at, beat);
    this.comp(r, bar, at, beat);
    for (const n of this.solo[bar]) this.synth.sax(this.sax, at(n.step), n.midi, n.len * beat * 0.5 * 0.95, n.vel);
  }

  /** ride 鈸「叮、叮—搭叮」，二、四拍踩一下，鼓刷一直在畫圈 */
  private drums(r: () => number, at: (s: number) => number, beat: number): void {
    const { synth, band } = this;
    for (const [step, vel] of [
      [0, 0.55],
      [2, 0.7],
      [3, 0.35],
      [4, 0.55],
      [6, 0.7],
      [7, 0.35],
    ]) {
      synth.ride(band, at(step), vel * (0.85 + r() * 0.3));
    }
    synth.brush(band, at(0), beat * 2, 0.45);
    synth.brush(band, at(4), beat * 2, 0.45);
  }

  /** walking bass：每拍一個音，第一拍是根音，換和弦前一拍用半音接過去 */
  private bass(bar: number, at: (s: number) => number, beat: number): void {
    // C2–G3：再低的音，筆電、手機喇叭放不出來
    const low = 36;
    const high = 55;
    for (let b = 0; b < 4; b++) {
      const ch = chordAt(CHANGES, bar, b * 2);
      const next = chordAt(CHANGES, b === 3 ? bar + 1 : bar, b === 3 ? 0 : (b + 1) * 2);
      let midi: number;
      if (b === 0 || chordAt(CHANGES, bar, (b - 1) * 2) !== ch) {
        midi = nearest(notesIn([ch.root % 12], low, high), this.lastBass);
      } else if (next !== ch) {
        const target = nearest(notesIn([next.root % 12], low, high), this.lastBass);
        midi = target + (target > this.lastBass ? -1 : 1);
      } else {
        const pool = notesIn(ch.tones, low, high).filter((n) => n !== this.lastBass);
        midi = nearest(pool, this.lastBass + (this.lastBass > 47 ? -3 : 3));
      }
      this.lastBass = midi;
      this.synth.upright(this.band, at(b * 2), midi, beat * 0.92, b === 0 ? 0.9 : 0.75);
    }
  }

  /** 鋼琴：每個和弦按一兩下，多半在反拍 */
  private comp(r: () => number, bar: number, at: (s: number) => number, beat: number): void {
    const chords = CHANGES.bars[bar];
    const half = 8 / chords.length;
    chords.forEach((ch, i) => {
      const spots = chords.length === 1 ? [[1], [3, 6], [0, 5], [3]] : [[1], [0], [3], [1, 3]];
      for (const s of pick(r, spots)) {
        this.synth.epiano(this.band, at(i * half + s), ch.voicing, beat * (s % 2 ? 0.45 : 0.7), 0.45 + r() * 0.15);
      }
    });
  }
}

/** 編一段 8 小節的即興 */
function compose(seed: number): Note[][] {
  const r = rng(seed * 104729 + 17);
  const theme: Motif = motif(r, CELLS, 2);
  const out: Note[][] = [];
  // 1–2：主題
  const a = play(theme, CHANGES, 0, 65 + Math.floor(r() * 5), SAX_RANGE);
  out.push(...a.bars);
  // 3：短短回一句；4：留給鋼琴
  const answer = play(motif(r, CELLS, 1), CHANGES, 2, a.last, SAX_RANGE);
  out.push(answer.bars[0], []);
  // 5–6：主題換到新的和弦上，起點高一點
  const a2 = play(theme, CHANGES, 4, Math.min(a.last + 4, 72), SAX_RANGE);
  out.push(...a2.bars);
  // 7：往下走；8：拉一個長音收尾
  const run = play(motif(r, CELLS, 1, DOWN), CHANGES, 6, a2.last, SAX_RANGE);
  const end = play(motif(r, LONG, 1, [-1, 0]), CHANGES, 7, run.last, SAX_RANGE);
  out.push(run.bars[0], end.bars[0]);
  return out;
}
