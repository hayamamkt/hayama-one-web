import type { Pattern } from '../../../core/site/rider-kit';
import { star } from './face';

/**
 * 衣服的花紋：一塊可以上下左右接起來的方形布（3D 的衣服、換裝面板的色塊共用）。
 * 底色是衣服的顏色，花的顏色自己配：淺色布配深一點的同色系，深色布配米白。
 */
export const TILE = 128;

type Ctx = CanvasRenderingContext2D;

export function drawPattern(c: Ctx, pattern: Pattern, base: string): void {
  const S = TILE;
  const H = S / 2;
  const light = isLight(base);
  /** 主花色、第二個花色（格紋的細線、花心） */
  const ink = light ? deep(base) : mix(base, 'fff8ea', 0.82);
  const accent = light ? '#fffdf6' : '#f2c14e';
  c.fillStyle = `#${base}`;
  c.fillRect(0, 0, S, S);
  c.fillStyle = ink;
  switch (pattern) {
    case 'stripe':
      c.fillRect(0, S * 0.3, S, S * 0.4);
      break;
    case 'pinstripe':
      for (const x of [0.25, 0.75]) c.fillRect(S * x - 7, 0, 14, S);
      break;
    case 'gingham':
      c.globalAlpha = 0.5;
      for (const at of [0, H]) {
        c.fillRect(0, at + H / 4, S, H / 2);
        c.fillRect(at + H / 4, 0, H / 2, S);
      }
      break;
    case 'tartan':
      c.globalAlpha = 0.5;
      c.fillRect(0, S * 0.28, S, S * 0.44);
      c.fillRect(S * 0.28, 0, S * 0.44, S);
      c.globalAlpha = 0.85;
      c.fillStyle = accent;
      c.fillRect(0, H - 4, S, 8);
      c.fillRect(H - 4, 0, 8, S);
      break;
    case 'dots':
      scatter((x, y) => disc(c, x, y, 17));
      break;
    case 'argyle':
      c.globalAlpha = 0.6;
      c.beginPath();
      c.moveTo(H, 0);
      c.lineTo(S, H);
      c.lineTo(H, S);
      c.lineTo(0, H);
      c.fill();
      c.globalAlpha = 0.9;
      c.strokeStyle = accent;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-8, -8);
      c.lineTo(S + 8, S + 8);
      c.moveTo(S + 8, -8);
      c.lineTo(-8, S + 8);
      c.stroke();
      break;
    case 'flowers':
      scatter((x, y) => {
        c.fillStyle = ink;
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
          disc(c, x + Math.cos(a) * 13, y + Math.sin(a) * 13, 10.5);
        }
        c.fillStyle = accent;
        disc(c, x, y, 8);
      });
      break;
    case 'stars':
      scatter((x, y) => star(c, ink, x, y, 23));
      break;
    case 'hearts':
      scatter((x, y) => heart(c, x, y, 21));
      break;
  }
  c.globalAlpha = 1;
}

/** 中間和四個角各一個：接起來就是錯開的一排排 */
function scatter(draw: (x: number, y: number) => void): void {
  draw(TILE / 2, TILE / 2);
  for (const x of [0, TILE]) for (const y of [0, TILE]) draw(x, y);
}

function disc(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function heart(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.3, x, y - r * 0.4);
  c.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.1, x, y + r);
  c.fill();
}

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

const isLight = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.3 * r + 0.59 * g + 0.11 * b > 150;
};

const mix = (a: string, b: string, k: number) => {
  const to = rgb(b);
  return `rgb(${rgb(a)
    .map((v, i) => Math.round(v + (to[i] - v) * k))
    .join(' ')})`;
};

/** 同色系深一點：顏色自己乘自己。白、灰這種沒有顏色的，就配海軍藍 */
const deep = (hex: string) => {
  const c = rgb(hex);
  if (Math.max(...c) - Math.min(...c) < 24) return '#3d5a85';
  return `rgb(${c.map((v) => Math.round((v * v * 0.92) / 255)).join(' ')})`;
};
