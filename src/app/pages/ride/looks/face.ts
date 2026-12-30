import { ITEMS } from '../../../core/site/rider-kit';
import type { Outfit } from '../../../core/site/outfit';

/**
 * 騎士的臉：眉毛、眼睛、嘴巴用 2D 畫布畫成一張貼圖（3D 的臉、換裝面板的小圖共用）。
 * 一張分上下兩半：上半張張眼、下半張閉眼，眨眼就是貼圖往下挪半張。
 * 座標照交接來的四張臉（寬 864、半張高 608，左右對稱軸在 432），臉的 UV 是照它做的，不要改。
 */
export const FACE_W = 864;
export const FACE_H = 608;

/** 左眼的中心、左右對稱軸 */
const EYE_X = 208;
const MID = FACE_W / 2;
const LASH = '#3c2a2a';
const LIP = '#934846';
/** 嘴巴裡面、舌頭 */
const INSIDE = '#6e2f33';
const TONGUE = '#e58a8a';

type Ctx = CanvasRenderingContext2D;

/** 有眼珠的眼睛：眼珠的大小和高度、睫毛 */
interface Iris {
  readonly ry: number;
  readonly cy: number;
  /** 眼尾那一撇（往上翹多少；沒有就不畫） */
  readonly wing?: number;
  /** 眼皮蓋下來多少（0～1） */
  readonly lid?: number;
  /** 整隻眼睛往外上方轉多少（弧度） */
  readonly tilt?: number;
  readonly star?: boolean;
}
const IRIS: Readonly<Record<string, Iris>> = {
  bright: { ry: 93, cy: 268 },
  lashes: { ry: 72, cy: 245, wing: 12 },
  sleepy: { ry: 80, cy: 258, lid: 0.42 },
  cat: { ry: 66, cy: 250, wing: 34, tilt: 0.16 },
  star: { ry: 93, cy: 268, star: true },
};
/** 豆豆眼：橢圓的半徑、高度 */
const BEAN: Readonly<Record<string, { rx: number; ry: number; cy: number }>> = {
  bean: { rx: 38.5, ry: 53, cy: 268.5 },
  dot: { rx: 34.5, ry: 47.5, cy: 243 },
};
/** 眉毛的高度 */
const BROW: Readonly<Record<string, number>> = {
  bright: 121,
  bean: 161,
  lashes: 122,
  dot: 147,
  sleepy: 136,
  cat: 118,
  star: 121,
  happy: 150,
  line: 156,
};

export interface FaceLook {
  readonly eyes: string;
  readonly mouth: string;
  /** 眼珠、頭髮的顏色（不含 #） */
  readonly iris: string;
  readonly hair: string;
}

/** 這一套穿搭的臉 */
export function faceOf(pick: Outfit['pick']): FaceLook {
  const eyes = ITEMS.eyes[pick.eyes];
  return {
    eyes: eyes.value,
    mouth: ITEMS.mouth[pick.mouth].value,
    iris: ITEMS.eye_color[pick.eye_color].value || eyes.color || '3c2a2a',
    hair: ITEMS.hair_color[pick.hair_color].value,
  };
}

/** 畫整張臉的貼圖（上半張張眼、下半張閉眼） */
export function drawFace(c: Ctx, look: FaceLook): void {
  c.clearRect(0, 0, FACE_W, FACE_H * 2);
  for (const shut of [false, true]) {
    c.save();
    c.translate(0, shut ? FACE_H : 0);
    drawBrows(c, look);
    drawEyes(c, look, shut);
    drawMouth(c, look.mouth);
    c.restore();
  }
}

/** 眉毛跟著頭髮的顏色走，比頭髮深一點 */
function drawBrows(c: Ctx, { eyes, hair }: FaceLook): void {
  const y = BROW[eyes] ?? 140;
  const color = shade(hair, 0.62);
  bothSides(c, () => arc(c, color, 23, [141, y + 15], [206, y - 13], [269, y + 13]));
}

export function drawEyes(c: Ctx, { eyes, iris }: FaceLook, shut = false): void {
  if (eyes === 'happy')
    return bothSides(c, () => arc(c, LASH, 26, [146, 286], [208, 178], [270, 286]));
  if (eyes === 'line')
    return bothSides(c, () => arc(c, LASH, 24, [148, 252], [208, 256], [268, 252]));
  const bean = BEAN[eyes];
  if (bean) {
    const { rx, ry, cy } = bean;
    if (shut)
      return bothSides(c, () =>
        arc(c, LASH, 26, [EYE_X - rx, cy + 12], [EYE_X, cy + 34], [EYE_X + rx, cy + 12]),
      );
    return onBoth(c, () => {
      oval(c, `#${iris}`, EYE_X, cy, rx, ry);
      oval(c, '#fff', EYE_X - 13, cy - 18, rx * 0.31, ry * 0.25);
    });
  }
  const e = IRIS[eyes] ?? IRIS['bright'];
  if (shut) {
    const y = e.cy + e.ry * 0.3;
    const out = e.wing ? y + 18 : y;
    return bothSides(c, () => {
      arc(c, LASH, 26, [139, out], [208, y + 34], [278, e.wing ? y - 18 : y]);
    });
  }
  // 眼珠和亮點兩邊方向一樣（光從同一邊來），睫毛左右對稱
  const lidY = e.cy - e.ry + e.ry * 2 * (e.lid ?? 0);
  onBoth(c, (side) => {
    c.save();
    tilt(c, e, side);
    if (e.lid) {
      c.beginPath();
      c.rect(EYE_X - 100, lidY, 200, 400);
      c.clip();
    }
    const top = e.cy - e.ry;
    const g = c.createLinearGradient(0, top + e.ry * 0.2, 0, top + e.ry * 1.55);
    g.addColorStop(0, shade(iris, 0.58));
    g.addColorStop(1, `#${iris}`);
    oval(c, g, EYE_X, e.cy, 70, e.ry);
    if (e.star) star(c, '#fff6d8', EYE_X, e.cy + 6, 46);
    else {
      oval(c, shade(iris, 0.36), EYE_X, e.cy - e.ry * 0.08, 32, e.ry * 0.5);
      const hy = e.lid ? lidY + 34 : e.cy - e.ry * 0.36;
      oval(c, '#fff', EYE_X - 24, hy, 21, e.ry * 0.24);
    }
    oval(c, 'rgb(255 255 255 / 0.85)', EYE_X + 25, e.cy + e.ry * 0.43, 11.5, e.ry * 0.135);
    c.restore();
  });
  bothSides(c, () => {
    c.save();
    tilt(c, e, -1);
    if (e.lid) arc(c, LASH, 30, [134, lidY + 10], [208, lidY - 14], [282, lidY + 10]);
    else lash(c, e);
    c.restore();
  });
}

/** 上睫毛：外圈比眼珠大一點，內圈留出眼珠，兩頭收尖 */
function lash(c: Ctx, { cy, ry, wing }: Iris): void {
  const top = cy - ry;
  const low = cy - ry * 0.08;
  /** 眼珠比較扁的，睫毛的兩側也跟著收短 */
  const k = ry / 93;
  c.fillStyle = LASH;
  c.beginPath();
  c.moveTo(138, low);
  c.bezierCurveTo(130, low - 24 * k, 131, low - 34 * k, 135, low - 42 * k);
  c.bezierCurveTo(152, top + 8 * k, 182, top - 12, 208, top - 12);
  c.bezierCurveTo(234, top - 12, 264, top + 8 * k, 281, low - 42 * k);
  c.bezierCurveTo(286, low - 34 * k, 285, low - 24 * k, 278, low);
  c.bezierCurveTo(270, low - 30 * k, 262, low - 32 * k, 253, low - 48 * k);
  c.bezierCurveTo(240, top + 24 * k, 226, top + 14, 208, top + 14);
  c.bezierCurveTo(190, top + 14, 176, top + 24 * k, 163, low - 48 * k);
  c.bezierCurveTo(154, low - 32 * k, 146, low - 30 * k, 138, low);
  c.fill();
  if (wing) arc(c, LASH, 20, [148, low - 38], [136, low - 26], [125, low - 6 - wing]);
}

const tilt = (c: Ctx, { cy, tilt = 0 }: Iris, side: number) => {
  if (!tilt) return;
  c.translate(EYE_X, cy);
  c.rotate(-side * tilt);
  c.translate(-EYE_X, -cy);
};

export function drawMouth(c: Ctx, mouth: string): void {
  switch (mouth) {
    case 'grin':
      return arc(c, LIP, 20, [363, 448], [MID, 502], [501, 448]);
    case 'open':
    case 'fang': {
      c.save();
      c.beginPath();
      c.moveTo(362, 440);
      c.quadraticCurveTo(MID, 458, 502, 440);
      c.bezierCurveTo(498, 540, 366, 540, 362, 440);
      c.fillStyle = INSIDE;
      c.fill();
      c.clip();
      oval(c, TONGUE, MID, 522, 46, 30);
      if (mouth === 'fang') {
        c.fillStyle = '#fff';
        c.beginPath();
        c.moveTo(382, 440);
        c.lineTo(414, 440);
        c.lineTo(399, 482);
        c.fill();
      }
      c.restore();
      return arc(c, LIP, 14, [362, 440], [MID, 458], [502, 440]);
    }
    case 'cat':
      arc(c, LIP, 17, [366, 442], [398, 498], [MID, 446]);
      return arc(c, LIP, 17, [MID, 446], [466, 498], [498, 442]);
    case 'oh':
      oval(c, LIP, MID, 468, 33, 40);
      return oval(c, INSIDE, MID, 470, 20, 27);
    case 'flat':
      return arc(c, LIP, 18, [390, 454], [MID, 454], [474, 454]);
    case 'tongue':
      c.beginPath();
      c.moveTo(414, 458);
      c.lineTo(470, 458);
      c.bezierCurveTo(474, 528, 412, 528, 414, 458);
      c.fillStyle = TONGUE;
      c.fill();
      return arc(c, LIP, 18, [372, 446], [MID, 480], [492, 446]);
    case 'smirk':
      return arc(c, LIP, 18, [386, 462], [452, 474], [492, 434]);
    default:
      return arc(c, LIP, 18, [394, 448], [MID, 465], [470, 448]);
  }
}

// ---------------------------------------------------------------- 筆刷

type Point = readonly [number, number];

/** 一筆弧線，兩頭圓圓的 */
function arc(c: Ctx, color: string, width: number, from: Point, bend: Point, to: Point): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo(...bend, ...to);
  c.stroke();
}

function oval(
  c: Ctx,
  fill: string | CanvasGradient,
  x: number,
  y: number,
  rx: number,
  ry: number,
): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

/** 圓角的五角星 */
export function star(c: Ctx, fill: string, x: number, y: number, r: number): void {
  c.fillStyle = c.strokeStyle = fill;
  c.lineJoin = 'round';
  c.lineWidth = r * 0.25;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = r * (i % 2 ? 0.45 : 0.88);
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
  c.stroke();
}

/** 左邊畫一次，左右翻過來再畫一次 */
function bothSides(c: Ctx, draw: () => void): void {
  draw();
  c.save();
  c.translate(FACE_W, 0);
  c.scale(-1, 1);
  draw();
  c.restore();
}

/** 左邊畫一次，搬到右眼再畫一次（不翻面）；side：左眼 -1、右眼 1 */
function onBoth(c: Ctx, draw: (side: number) => void): void {
  draw(-1);
  c.save();
  c.translate((MID - EYE_X) * 2, 0);
  draw(1);
  c.restore();
}

/** 顏色變暗：每個色頻乘上 k */
function shade(hex: string, k: number): string {
  const n = parseInt(hex, 16);
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k)).join(' ')})`;
}
