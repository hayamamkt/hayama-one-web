import {
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { formatTime } from '../../../core/site/ride';

/**
 * 秒數牌上的字：左邊三個字元、右邊時間。12 塊牌子的牌面畫在同一張貼圖上、併成一個網格，只多一次繪製。
 */
const COLS = 2;
const CELL_W = 512;
const CELL_H = 85;
const SIZE = [1024, 512] as const;
const FONT = "'Chakra Petch', system-ui, sans-serif";
const WOOD = ['#E3BE8C', '#DDB581', '#E9C89A'];
const INK = '#3b2415';
const TIME = '#7a2f1d';

export class CharmSigns {
  readonly mesh: Mesh;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private rows: readonly { initials: string; seconds: number }[] = [];

  /** at 是每塊牌面的中心，w、h 是牌面大小 */
  constructor(
    private readonly at: readonly Vector3[],
    w: number,
    h: number,
  ) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = SIZE;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8; // 斜斜地看，字才不會糊成一團
    const material = new MeshStandardMaterial({ map: this.texture, roughness: 0.85 });
    material.addEventListener('dispose', () => this.texture.dispose());
    this.mesh = new Mesh(
      mergeGeometries(
        at.map((p, i) => {
          const face = new PlaneGeometry(w, h).translate(p.x, p.y, p.z);
          const [x, y] = cell(i);
          const uv = face.attributes['uv'];
          for (let k = 0; k < uv.count; k++)
            uv.setXY(
              k,
              (x + uv.getX(k) * CELL_W) / SIZE[0],
              1 - (y + (1 - uv.getY(k)) * CELL_H) / SIZE[1],
            );
          return face;
        }),
      ),
      material,
    );
    this.mesh.name = 'charm_signs';
    this.mesh.receiveShadow = true;
    this.draw();
    // 字型還沒載好就先用系統的字，載好再畫一次
    void document.fonts?.load(`700 60px ${FONT}`, 'A0').then(
      () => this.draw(),
      () => null,
    );
  }

  write(rows: readonly { initials: string; seconds: number }[]): void {
    this.rows = rows;
    this.draw();
  }

  private draw(): void {
    const c = this.ctx;
    c.textBaseline = 'middle';
    this.at.forEach((_, i) => {
      const [x, y] = cell(i);
      c.fillStyle = WOOD[(i + Math.floor(i / 4)) % WOOD.length];
      c.fillRect(x, y, CELL_W, CELL_H);
      const row = this.rows[i];
      if (!row) return;
      const mid = y + CELL_H / 2 + 5;
      c.font = `700 76px ${FONT}`;
      c.fillStyle = INK;
      c.textAlign = 'center';
      [...row.initials].forEach((ch, k) => c.fillText(ch, x + 48 + k * 58, mid)); // 每個字一格，三個字才對齊
      c.font = `700 68px ${FONT}`;
      c.fillStyle = TIME;
      c.textAlign = 'right';
      c.fillText(formatTime(row.seconds), x + CELL_W - 22, mid, 270);
    });
    this.texture.needsUpdate = true;
  }
}

function cell(i: number): [x: number, y: number] {
  return [(i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H];
}
