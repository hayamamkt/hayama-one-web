import {
  Box3,
  BoxGeometry,
  type BufferGeometry,
  type Camera,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 部屋門口路邊的紫色信箱，首頁和騎車頁共用。
 * 有沒拆的信：紅旗豎起來、信封從投信口露出來、頭上浮一塊「有信」；沒有信：旗子放平，信和牌子都收起來。
 *
 * 島的模型裡（tools/blender/room.py）原本有一個信箱在房子側面，被向日葵擋住。
 * 信箱開張時把那一個收掉，換成這一個；還沒開張的話，島跟原本一模一樣。
 */

/** 柱腳（島上的公尺），在部屋門前小路跟馬路的交叉口旁；開口斜斜朝著路口 */
export const MAILBOX_AT = new Vector3(-35.2, 1.1, 28.2);
const FACING = -0.35;
/** 模型裡原本的信箱（柱子和箱子）佔的範圍，要包住整個物件 */
const OLD = new Box3(new Vector3(-32.45, 1, 18.1), new Vector3(-31.75, 3.5, 19.1));

/** 箱子的大小，和底部離地多高 */
const SIZE = { w: 0.66, h: 0.58, d: 0.92 };
const POST = 1.35;
const PURPLE = '#7B4DFF';

export class MailPost {
  readonly root = new Group();
  private readonly flag: Mesh;
  private readonly letters: Mesh;
  private readonly sign = new MailSign();
  private time = 0;

  constructor() {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const front = SIZE.d / 2;
    const slot = POST + SIZE.h * 0.56;
    const box = new Mesh(
      mergeGeometries([
        tint(new BoxGeometry(0.16, POST + 0.1, 0.16).translate(0, POST / 2, 0), '#8A5A3B'),
        tint(
          new RoundedBoxGeometry(SIZE.w, SIZE.h, SIZE.d, 3, 0.13).translate(
            0,
            POST + SIZE.h / 2,
            0,
          ),
          PURPLE,
        ),
        tint(new PlaneGeometry(0.46, 0.08).translate(0, slot, front + 0.004), '#2B1A66'),
      ]),
      material,
    );
    // 旗子：轉軸在信箱右側
    this.flag = new Mesh(
      mergeGeometries([
        tint(new CylinderGeometry(0.03, 0.03, 0.72, 8).translate(0, 0.36, 0), '#F7F4EE'),
        tint(new BoxGeometry(0.035, 0.24, 0.38).translate(0, 0.6, 0.19), '#FF5A4F'),
      ]),
      material,
    );
    this.flag.position.set(SIZE.w / 2 + 0.05, POST + SIZE.h * 0.45, -0.1);
    // 塞不進去的兩封信
    this.letters = new Mesh(
      mergeGeometries([
        tint(
          new BoxGeometry(0.42, 0.3, 0.02)
            .rotateX(0.75)
            .translate(-0.02, slot + 0.06, front + 0.08),
          '#FFF6E4',
        ),
        tint(
          new BoxGeometry(0.32, 0.24, 0.02).rotateX(0.5).translate(0.05, slot + 0.12, front + 0.04),
          '#CFE7F5',
        ),
      ]),
      material,
    );
    this.root.name = 'mail_post';
    this.root.position.copy(MAILBOX_AT);
    this.root.rotation.y = FACING;
    this.root.add(box, this.flag, this.letters);
    this.root.traverse((o) => (o.castShadow = o.receiveShadow = true));
    this.root.add(this.sign.sprite);
    this.set(false);
  }

  /** 搬到路邊：把模型裡原本那個信箱收掉 */
  static install(island: Object3D): MailPost {
    for (const mesh of meshesOf(island.getObjectByName('bld_blog'))) cutOut(mesh, OLD);
    return new MailPost();
  }

  /** 有沒有沒拆的信 */
  set(mail: boolean): void {
    this.letters.visible = this.sign.sprite.visible = mail;
    this.flag.rotation.x = mail ? 0 : Math.PI / 2;
  }

  /** 牌子上的字跟著語言換 */
  setWord(word: string): void {
    this.sign.write(word);
  }

  /** 牌子輕輕飄，離得遠就放大一點 */
  update(dt: number, camera: Camera, animate: boolean): void {
    if (!this.sign.sprite.visible) return;
    if (animate) this.time += dt;
    this.sign.float(camera.position.distanceTo(this.root.position), this.time);
  }
}

// ---------------------------------------------------------------- 「有信」的牌子

/** 畫布（像素）和它在島上的寬度（公尺） */
const PIXELS = [384, 200] as const;
const WIDTH = 1.5;
/** 牌子下緣離地多高 */
const UP = POST + SIZE.h + 0.62;
/** 離鏡頭這麼遠以後開始放大，最多幾倍 */
const NEAR = 14;
const GROW_MAX = 3;
const RED = '#E8453C';

class MailSign {
  readonly sprite: Sprite;
  private readonly pen: CanvasRenderingContext2D | null;
  private readonly map: CanvasTexture;
  private word = '';

  constructor() {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = PIXELS;
    this.pen = canvas.getContext('2d');
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
    this.map.anisotropy = 4;
    // 不吃燈光，晚上也一樣亮
    const material = new SpriteMaterial({ map: this.map, depthWrite: false, toneMapped: false });
    this.sprite = new Sprite(material);
    this.sprite.center.set(0.5, 0);
    this.float(0, 0);
  }

  write(word: string): void {
    if (word === this.word || !this.pen) return;
    this.word = word;
    draw(this.pen, word);
    this.map.needsUpdate = true;
  }

  float(distance: number, time: number): void {
    const size = MathUtils.clamp(distance / NEAR, 1, GROW_MAX);
    this.sprite.position.y = UP + Math.sin(time * 2.2) * 0.06 * size;
    this.sprite.scale.set(WIDTH * size, (WIDTH * size * PIXELS[1]) / PIXELS[0], 1);
  }
}

/** 紅底白字的對話框，左邊一個小信封 */
function draw(c: CanvasRenderingContext2D, word: string): void {
  const [w, h] = PIXELS;
  const edge = 10;
  const tip = 30;
  const low = h - tip - edge;
  c.clearRect(0, 0, w, h);
  c.beginPath();
  c.roundRect(edge, edge, w - edge * 2, low - edge, 44);
  c.moveTo(w / 2 - tip, low - 1);
  c.lineTo(w / 2, low + tip);
  c.lineTo(w / 2 + tip, low - 1);
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = edge * 2;
  c.strokeStyle = '#fff8e7';
  c.stroke();
  c.fillStyle = RED;
  c.fill();

  const mid = (edge + low) / 2;
  const [x, y, ew, eh] = [44, mid - 34, 98, 68];
  c.fillStyle = '#fff8e7';
  c.beginPath();
  c.roundRect(x, y, ew, eh, 10);
  c.fill();
  c.lineWidth = 8;
  c.strokeStyle = RED;
  c.beginPath();
  c.moveTo(x + 6, y + 8);
  c.lineTo(x + ew / 2, y + eh * 0.58);
  c.lineTo(x + ew - 6, y + 8);
  c.stroke();

  c.fillStyle = '#fff8e7';
  c.font = '900 92px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(word, (x + ew + w - 20) / 2, mid + 5, w - x - ew - 56);
}

// ---------------------------------------------------------------- 網格

function meshesOf(root: Object3D | undefined): Mesh[] {
  const list: Mesh[] = [];
  root?.traverse((o) => o instanceof Mesh && list.push(o));
  return list;
}

/** 拿掉整個落在範圍裡的三角形，其他的不動 */
function cutOut(mesh: Mesh, box: Box3): void {
  const { index, attributes } = mesh.geometry as BufferGeometry;
  if (!index) return;
  mesh.updateWorldMatrix(true, false);
  const inside = (i: number) =>
    box.containsPoint(
      AT.fromBufferAttribute(attributes['position']!, i).applyMatrix4(mesh.matrixWorld),
    );
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!face.every(inside)) kept.push(...face);
  }
  if (kept.length < index.count) mesh.geometry.setIndex(kept);
}

const AT = new Vector3();

function tint(source: BufferGeometry, color: string): BufferGeometry {
  // 圓角箱子沒有索引，其他的有；統一拆開才併得起來
  const g = source.index ? source.toNonIndexed() : source;
  const { r, g: green, b } = new Color(color);
  const n = g.getAttribute('position').count;
  g.setAttribute(
    'color',
    new Float32BufferAttribute(Array.from({ length: n }, () => [r, green, b]).flat(), 3),
  );
  return g;
}
