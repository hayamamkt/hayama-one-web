/**
 * 把打卡點拍到的那一幕合成一張明信片：米白色的卡片、照片、右上角一張郵票，
 * 底下寫地點、島名、日期和 HAYAMA.ONE。純 canvas 2D，只在瀏覽器裡用。
 */

/** 照片的大小（3:2）；RideScene 拍下來就是這個大小 */
export const PHOTO_W = 1200;
export const PHOTO_H = 800;

const PAD = 40;
const FOOT = 150;
const W = PHOTO_W + PAD * 2;
const H = PHOTO_H + PAD + FOOT;

export interface PostcardText {
  /** 地點（大字） */
  place: string;
  island: string;
  /** 郵票上的圖案 */
  stamp: string;
  /** 郵票的底色 */
  tint: string;
  date: Date;
}

export function composePostcard(photo: CanvasImageSource, text: PostcardText): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';

  ctx.fillStyle = '#FBF7EE';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(photo, PAD, PAD, PHOTO_W, PHOTO_H);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD, PAD, PHOTO_W, PHOTO_H);

  drawStamp(ctx, W - PAD - 150, PAD + 24, text, font);

  const base = PAD + PHOTO_H;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#2B2B2B';
  ctx.font = `700 46px ${font}`;
  ctx.fillText(text.place, PAD + 8, base + 68);
  ctx.fillStyle = '#7A7368';
  ctx.font = `500 28px ${font}`;
  ctx.fillText(`${text.island}・${formatDate(text.date)}`, PAD + 8, base + 112);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#7B4DFF';
  ctx.font = `700 26px ${font}`;
  ctx.fillText(spaced('HAYAMA.ONE'), W - PAD - 8, base + 106);
  drawPostmark(ctx, W - PAD - 300, base + 66, text.date, font);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('明信片合成失敗'))),
      'image/jpeg',
      0.86,
    ),
  );
}

/** 郵票：白色鋸齒邊、上色的底、中間一個圖案。先畫在另一張小畫布上挖齒孔，才不會連照片一起挖穿 */
function drawStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: PostcardText,
  font: string,
): void {
  const w = 126;
  const h = 154;
  const r = 6;
  const stamp = document.createElement('canvas');
  stamp.width = w;
  stamp.height = h;
  const s = stamp.getContext('2d')!;
  s.fillStyle = '#FFFFFF';
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = 'destination-out';
  s.beginPath();
  for (let i = r; i < w; i += r * 2.4) {
    s.moveTo(i + r, 0);
    s.arc(i, 0, r, 0, Math.PI * 2);
    s.moveTo(i + r, h);
    s.arc(i, h, r, 0, Math.PI * 2);
  }
  for (let i = r; i < h; i += r * 2.4) {
    s.moveTo(r, i);
    s.arc(0, i, r, 0, Math.PI * 2);
    s.moveTo(w + r, i);
    s.arc(w, i, r, 0, Math.PI * 2);
  }
  s.fill();
  s.globalCompositeOperation = 'source-over';
  s.fillStyle = text.tint;
  s.fillRect(12, 12, w - 24, h - 24);
  s.textAlign = 'center';
  s.textBaseline = 'middle';
  s.font = `64px ${font}`;
  s.fillText(text.stamp, w / 2, h / 2 - 10);
  s.fillStyle = '#FFFFFF';
  s.font = `700 14px ${font}`;
  s.fillText('HAYAMA', w / 2, h - 30);

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(0.05);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.drawImage(stamp, -w / 2, -h / 2);
  ctx.restore();
}

/** 郵戳：兩圈圓、中間日期 */
function drawPostmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  date: Date,
  font: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12);
  ctx.strokeStyle = 'rgba(123, 77, 255, 0.55)';
  ctx.fillStyle = 'rgba(123, 77, 255, 0.6)';
  ctx.lineWidth = 3;
  for (const r of [54, 46]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 14px ${font}`;
  ctx.fillText(formatDate(date), 0, 0);
  ctx.restore();
}

function formatDate(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`;
}

/** 字母之間空一點（canvas 的 letterSpacing 不是每個瀏覽器都有） */
function spaced(s: string): string {
  return s.split('').join(' ');
}
