import { ITEMS, type Pattern } from '../../../core/site/rider-kit';
import { drawEyes, drawMouth } from './face';
import { drawPattern, TILE } from './pattern';

/** 換裝面板的小圖：跟 3D 用同一套畫法，看到什麼就穿到什麼。畫過的留著，不用再畫 */
const drawn = new Map<string, string>();

function thumb(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  let url = drawn.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!);
    drawn.set(key, (url = canvas.toDataURL()));
  }
  return url;
}

/** 花布（可以直接當 CSS 的 background）：縮小一點，看得出接起來的樣子 */
export const patternCss = (pattern: Pattern, color: string): string =>
  `url(${thumb(`${pattern}.${color}`, TILE, TILE, (c) => drawPattern(c, pattern, color))}) center / 60%`;

export const eyesImage = (eyes: string, iris: string): string =>
  thumb(`eyes.${eyes}.${iris}`, 200, 90, (c) => {
    c.scale(0.3, 0.3);
    c.translate(-99, -110);
    drawEyes(c, { eyes, iris, mouth: '', hair: '' });
  });

export const mouthImage = (mouth: string): string =>
  thumb(`mouth.${mouth}`, 200, 130, (c) => {
    c.translate(-332, -412);
    drawMouth(c, mouth);
  });

/** 髮型的小照片：tools/ride-kit/portraits.mjs 照 ITEMS.hair 的順序拍成一大張，一排 HAIR_COLS 張 */
export const HAIR_COLS = 6;
export const HAIR_SHEET = 'url(/art/ride/hair.webp)';
const HAIR_ROWS = Math.ceil(ITEMS.hair.length / HAIR_COLS);
export const hairPosition = (i: number): string =>
  `${((i % HAIR_COLS) / (HAIR_COLS - 1)) * 100}% ${(Math.floor(i / HAIR_COLS) / (HAIR_ROWS - 1)) * 100}%`;
