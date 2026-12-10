/** 樂理小工具：音高、和弦、可重現的亂數 */

export const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** 種子固定就會得到同一串亂數：同一段樂句可以重複出現，聽起來才像一首歌 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)];

export interface Chord {
  /** 根音（低音聲部用，大約在 E1–D2） */
  root: number;
  /** 鋼琴的和弦聲位（不含根音的那種，比較爵士） */
  voicing: number[];
  /** 和弦音（旋律落在強拍時用） */
  tones: number[];
  /** 這個和弦上可以用的音階（pitch class 0–11） */
  scale: number[];
}

const QUALITY: Record<string, { tones: number[]; voicing: number[]; scale: number[] }> = {
  // tones / voicing 都是相對根音的半音數
  maj7: { tones: [0, 4, 7, 11], voicing: [4, 7, 11, 14], scale: [0, 2, 4, 7, 9, 11] },
  m7: { tones: [0, 3, 7, 10], voicing: [3, 7, 10, 14], scale: [0, 2, 3, 5, 7, 9, 10] },
  '7': { tones: [0, 4, 7, 10], voicing: [4, 9, 10, 14], scale: [0, 2, 4, 7, 9, 10] },
  '7b9': { tones: [0, 4, 7, 10], voicing: [4, 10, 13, 19], scale: [0, 1, 4, 7, 10] },
  m6: { tones: [0, 3, 7, 9], voicing: [3, 9, 14, 19], scale: [0, 2, 3, 5, 7, 9] },
  '7sus': { tones: [0, 5, 7, 10], voicing: [5, 10, 14, 17], scale: [0, 2, 5, 7, 9, 10] },
};

const NOTE: Record<string, number> = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

/** 'Gm7'、'C7'、'Fmaj7'、'Bbm6' → Chord。鋼琴聲位放在中央 C 附近 */
export function chord(name: string): Chord {
  const m = /^([A-G]b?)(.*)$/.exec(name)!;
  const pc = NOTE[m[1]];
  const q = QUALITY[m[2] === 'm' ? 'm7' : m[2]];
  if (!q) throw new Error(`不認得的和弦：${name}`);
  const root = 28 + ((pc - 4 + 12) % 12); // E1 起算
  const base = 52 + ((pc - 4 + 12) % 12); // 聲位從 E3 起算
  const voicing = q.voicing.map((i) => base + i).map((n) => (n > 72 ? n - 12 : n));
  return {
    root,
    voicing: voicing.sort((a, b) => a - b),
    tones: q.tones.map((i) => (pc + i) % 12),
    scale: q.scale.map((i) => (pc + i) % 12),
  };
}

/** 在 [low, high] 範圍內，列出屬於這些 pitch class 的所有音 */
export function notesIn(pcs: number[], low: number, high: number): number[] {
  const out: number[] = [];
  for (let n = low; n <= high; n++) if (pcs.includes(n % 12)) out.push(n);
  return out;
}

/** 離 target 最近的那個音 */
export function nearest(notes: number[], target: number): number {
  return notes.reduce((best, n) => (Math.abs(n - target) < Math.abs(best - target) ? n : best));
}
