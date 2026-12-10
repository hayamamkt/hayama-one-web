/**
 * 旋律產生器：先做一個「動機」（每小節的節奏型＋每個音往上或往下走幾步），
 * 再把它套到和弦上。同一個動機換一組和弦重彈，就是主題的變奏。
 */
import { Chord, nearest, notesIn, pick } from './theory';

/** 一小節裡的節奏：[第幾格開始, 長幾格]（格子大小由歌決定：爵士是八分音符、city pop 是十六分音符） */
export type Cell = readonly (readonly [number, number])[];

export interface Note {
  step: number;
  len: number;
  midi: number;
  vel: number;
}

export interface Motif {
  cells: Cell[];
  moves: number[][];
}

export interface Changes {
  /** 每小節的和弦：一個佔滿整小節，兩個各佔一半 */
  readonly bars: readonly (readonly Chord[])[];
  /** 一小節幾格 */
  readonly steps: number;
}

export function chordAt(changes: Changes, bar: number, step: number): Chord {
  const chords = changes.bars[bar % changes.bars.length];
  return chords[Math.min(chords.length - 1, Math.floor((step / changes.steps) * chords.length))];
}

/** 旋律多半是一步一步走，偶爾跳一下 */
const MOVES = [-1, -1, -1, 1, 1, 1, -2, 2, 2, -3, 3, 0];

export function motif(r: () => number, cells: readonly Cell[], bars: number, moves = MOVES): Motif {
  const picked = Array.from({ length: bars }, () => pick(r, cells));
  return { cells: picked, moves: picked.map((c) => c.map(() => pick(r, moves))) };
}

/**
 * 把動機從第 startBar 小節開始彈出來。from 是起始音高，回傳每小節的音和最後一個音（接下一句用）
 */
export function play(
  m: Motif,
  changes: Changes,
  startBar: number,
  from: number,
  range: readonly [number, number],
): { bars: Note[][]; last: number } {
  let pitch = from;
  const strongEvery = changes.steps / 2;
  const bars = m.cells.map((cell, i) =>
    cell.map(([step, len], j) => {
      const ch = chordAt(changes, startBar + i, step);
      const pool = notesIn(ch.scale, range[0], range[1]);
      const at = pool.indexOf(nearest(pool, pitch));
      let midi = pool[Math.max(0, Math.min(pool.length - 1, at + m.moves[i][j]))];
      const strong = step % strongEvery === 0;
      // 強拍和長音落在和弦音上，聽起來才「對」
      if (strong || len >= strongEvery) midi = nearest(notesIn(ch.tones, range[0], range[1]), midi);
      pitch = midi;
      return { step, len, midi, vel: 0.62 + (strong ? 0.16 : 0) + Math.min(len, 4) * 0.03 };
    }),
  );
  return { bars, last: pitch };
}
