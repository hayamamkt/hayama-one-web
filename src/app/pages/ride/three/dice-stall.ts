import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './charm-models';
import type { Bench } from './plaza-walk';

/**
 * 骰子廣場的骰子攤：一箱骰子加一塊牌子，老闆人在碼頭，所以沒有人顧。
 * 擺在廣場東北邊，離三張長椅都有 7 公尺：坐下來轉鏡頭碰不到它，也不擋許願的路。
 */

/** 離廣場中心多遠（公尺，-z 是北邊）、面向哪裡（弧度） */
const OFF = new Vector3(6, 0, -6);
const FACING = -0.4;
/** 佔地的半寬、半深 */
const HALF_W = 0.95;
const HALF_D = 0.5;

const WOOD = ['#B5804F', '#C4915E', '#A87446'];
const DARK = '#8A5A3B';
const DICE = ['#FFFDF7', '#8A5BE0', '#F2857B', '#F2B632'];
/** 牌子的大小（公尺）和貼圖 */
const SIGN = [1.25, 0.62] as const;
const PIXELS = [512, 254] as const;

export class DiceStall {
  readonly root = new Group();
  /** 走路時要繞開的範圍（跟長椅同一種寫法） */
  readonly block: Bench;
  private readonly sign = new CanvasTexture(document.createElement('canvas'));

  /** center 是廣場中心（鋪面的高度），words 是牌子上的字 */
  constructor(center: Vector3, words: readonly string[]) {
    this.root.name = 'thing_dice_stall';
    this.root.position.copy(center).add(OFF);
    this.root.rotation.y = FACING;
    this.write(words);
    this.root.add(build(), board(this.sign));
    this.root.traverse((o) => (o.castShadow = o.receiveShadow = true));
    this.block = {
      x: this.root.position.x,
      z: this.root.position.z,
      ax: Math.cos(FACING),
      az: -Math.sin(FACING),
      hl: HALF_W,
      hw: HALF_D,
      seatY: 0,
    };
  }

  /** 牌子上寫什麼（一行一句）；換語言時重寫 */
  write(words: readonly string[]): void {
    const canvas = this.sign.image as HTMLCanvasElement;
    [canvas.width, canvas.height] = PIXELS;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#FFF6E4';
    c.fillRect(0, 0, ...PIXELS);
    c.fillStyle = '#3A2A22';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const line = PIXELS[1] / (words.length + 0.6);
    words.forEach((text, i) => {
      c.font = `800 ${Math.min(62, line * 0.72)}px system-ui, sans-serif`;
      c.fillText(text, PIXELS[0] / 2, line * (i + 0.8), PIXELS[0] - 40);
    });
    this.sign.needsUpdate = true;
  }
}

/** 木箱、滿出來的骰子、牌子的柱子，併成一個網格 */
function build(): Mesh {
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, color: string) => parts.push(paint(g, new Color(color)));
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) =>
    add(new BoxGeometry(w, h, d).translate(x, y, z), color);

  // 木箱：前後左右各三片木板，四個角有柱子
  const [cx, w, d] = [-0.38, 0.95, 0.7];
  for (let row = 0; row < 3; row++) {
    const y = 0.12 + row * 0.18;
    const color = WOOD[row]!;
    for (const s of [-1, 1]) {
      box(w, 0.16, 0.04, cx, y, (s * d) / 2, color);
      box(0.04, 0.16, d, cx + (s * w) / 2, y, 0, color);
    }
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      box(0.07, 0.6, 0.07, cx + sx * (w / 2 - 0.02), 0.3, sz * (d / 2 - 0.02), DARK);
  box(w - 0.04, 0.04, d - 0.04, cx, 0.4, 0, DARK);

  // 骰子：箱子裡堆兩層，一顆掉在外面。位置寫死，每次來都一樣
  const dice: [x: number, y: number, z: number, size: number][] = [
    [-0.68, 0.5, -0.17, 0.2],
    [-0.4, 0.5, -0.16, 0.22],
    [-0.12, 0.5, -0.17, 0.2],
    [-0.65, 0.5, 0.15, 0.22],
    [-0.36, 0.5, 0.16, 0.2],
    [-0.1, 0.5, 0.14, 0.22],
    [-0.52, 0.67, 0, 0.2],
    [-0.24, 0.67, 0.02, 0.21],
    [0.32, 0.09, 0.36, 0.18],
  ];
  dice.forEach(([x, y, z, size], i) => {
    const turn = new Euler(i < 8 ? (i % 3) * 0.25 : 0, i * 1.1, i < 8 ? (i % 2) * 0.3 : 0);
    const at = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(turn),
      new Vector3(1, 1, 1),
    );
    const color = DICE[i % DICE.length]!;
    add(new BoxGeometry(size, size, size).applyMatrix4(at), color);
    // 朝上那面一個點、朝前那面兩個點
    const dot = new Color(i % DICE.length === 0 ? '#3A2A22' : '#FFFFFF').getStyle();
    const pip = (px: number, py: number, front: boolean) => {
      const g = new CylinderGeometry(size * 0.1, size * 0.1, 0.006, 10);
      if (front) g.rotateX(Math.PI / 2).translate(px * size, py * size, size / 2);
      else g.translate(px * size, size / 2, py * size);
      add(g.applyMatrix4(at), dot);
    };
    pip(0, 0, false);
    pip(-0.22, 0.22, true);
    pip(0.22, -0.22, true);
  });

  // 牌子：一根柱子、一塊有框的板子
  box(0.09, 1.55, 0.09, 0.42, 0.775, -0.12, DARK);
  box(SIGN[0] + 0.1, SIGN[1] + 0.1, 0.05, 0.42, 1.4, -0.05, DARK);
  const mesh = new Mesh(
    mergeGeometries(parts),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
  );
  mesh.name = 'dice_stall_wood';
  return mesh;
}

function board(map: CanvasTexture): Mesh {
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const material = new MeshStandardMaterial({ map, roughness: 0.85 });
  material.addEventListener('dispose', () => map.dispose());
  const mesh = new Mesh(new PlaneGeometry(...SIGN).translate(0.42, 1.4, -0.02), material);
  mesh.name = 'dice_stall_sign';
  return mesh;
}
