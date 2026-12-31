import { GLYPHS } from './puliu-glyphs';

/**
 * 噗溜講話的漫畫對話泡泡：手寫字，外面一圈手繪的線。
 * 醒著是圓圓的泡泡加一根尾巴，睡著是一朵雲加兩顆小泡泡。尾巴尖端指著牠的頭，泡泡往右上長。
 */
export interface Bubble {
  /** 畫布多大（像素） */
  width: number;
  height: number;
  /** 尾巴尖端在畫布的哪裡（0～1，左下角是 0,0） */
  tip: readonly [number, number];
  draw: (g: CanvasRenderingContext2D) => void;
}

const INK = '#2e2c39';
const PAPER = '#fffdf6';
/** 字多大、筆畫再描粗多少、線多粗（像素） */
const FONT = 104;
const BOLD = 2;
const LINE = 9;
/** 泡泡比字左右、上下各多出多少；畫布邊緣留多少；尾巴多長 */
const PAD = [44, 40] as const;
const EDGE = 12;
const TAIL = 46;
/** 每個字歪一點、高低差一點，才像手寫的 */
const TILT = [-0.07, 0.05, -0.03, 0.06, -0.05, 0.04];
const SWAY = [2, -4, 3, -2, 4, -3];

export function puliuBubble(words: string, asleep: boolean): Bubble {
  const letters = [...words].map((c) => GLYPHS[c] ?? GLYPHS['…']);
  const text = letters.reduce((sum, [wide]) => sum + (wide * FONT) / 1000, 0);
  const [rx, ry] = [text / 2 + PAD[0] + (asleep ? 18 : 0), FONT / 2 + PAD[1]];
  const width = Math.ceil((rx + EDGE) * 2);
  const height = Math.ceil((ry + EDGE) * 2 + TAIL + (asleep ? 14 : 0));
  const [cx, cy] = [width / 2, ry + EDGE];
  const tip = [cx - rx * 0.62, height - EDGE] as const;

  return {
    width,
    height,
    tip: [tip[0] / width, 1 - tip[1] / height],
    draw: (g) => {
      g.lineJoin = g.lineCap = 'round';
      g.lineWidth = LINE;
      g.strokeStyle = INK;
      g.fillStyle = PAPER;
      if (asleep) cloud(g, cx, cy, rx, ry, tip);
      else balloon(g, cx, cy, rx, ry, tip);

      g.fillStyle = INK;
      g.lineWidth = BOLD;
      let x = cx - text / 2;
      letters.forEach(([wide, path], i) => {
        const w = (wide * FONT) / 1000;
        g.save();
        g.translate(x + w / 2, cy + SWAY[i % SWAY.length]);
        g.rotate(TILT[i % TILT.length]);
        g.scale(FONT / 1000, FONT / 1000);
        g.translate(-wide / 2, 380); // 基線在字的正中間往下一點
        g.lineWidth = (BOLD * 1000) / FONT;
        const stroke = new Path2D(path);
        g.fill(stroke);
        g.stroke(stroke);
        g.restore();
        x += w;
      });
    },
  };
}

type Pen = CanvasRenderingContext2D;
type Tip = readonly [number, number];

/** 圓泡泡：半徑忽大忽小一點點，像徒手畫的；左下角拉出一根尾巴 */
function balloon(g: Pen, cx: number, cy: number, rx: number, ry: number, tip: Tip): void {
  const at = (a: number): [number, number] => {
    const r = 1 + 0.018 * Math.sin(a * 3 + 1) + 0.012 * Math.sin(a * 5);
    // 比橢圓方一點，字的四個角才不會頂到邊
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [
      cx + rx * r * 0.97 * Math.sign(c) * Math.abs(c) ** 0.8,
      cy + ry * r * 0.97 * Math.sign(s) * Math.abs(s) ** 0.8,
    ];
  };
  // 尾巴接在這兩個角度之間（往下是 π/2，往左是 π）
  const [from, to] = [Math.PI * 0.72, Math.PI * 0.6 + Math.PI * 2];
  g.beginPath();
  for (let i = 0; i <= 64; i++) g.lineTo(...at(from + ((to - from) * i) / 64));
  const [ex, ey] = at(to);
  const [sx, sy] = at(from);
  g.quadraticCurveTo(ex - 6, (ey + tip[1]) / 2 + 6, ...tip);
  g.quadraticCurveTo(sx + 4, (sy + tip[1]) / 2, sx, sy);
  g.closePath();
  g.fill();
  g.stroke();
}

/** 夢話的雲：一圈圓弧，底下兩顆越來越小的泡泡 */
function cloud(g: Pen, cx: number, cy: number, rx: number, ry: number, tip: Tip): void {
  const puffs = Math.round((rx + ry) / 26);
  const at = (i: number): [number, number] => {
    const a = (i / puffs) * Math.PI * 2 + 0.2;
    return [cx + Math.cos(a) * rx * 0.9, cy + Math.sin(a) * ry * 0.86];
  };
  g.beginPath();
  g.moveTo(...at(0));
  for (let i = 1; i <= puffs; i++) {
    const [[ax, ay], [bx, by]] = [at(i - 1), at(i)];
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    const len = Math.hypot(mx - cx, my - cy);
    const out = 0.42 * Math.hypot(bx - ax, by - ay) + (i % 2) * 4;
    g.quadraticCurveTo(mx + ((mx - cx) / len) * out, my + ((my - cy) / len) * out, bx, by);
  }
  g.closePath();
  g.fill();
  g.stroke();
  for (const [x, y, r] of [
    [tip[0] + 22, tip[1] - 40, 17],
    [tip[0] + 2, tip[1] - 11, 10],
  ]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}
