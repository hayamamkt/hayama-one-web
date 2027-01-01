import {
  type Camera,
  CanvasTexture,
  Group,
  MathUtils,
  type Object3D,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';

/**
 * 街機小螃蟹頭上飄的牌子，永遠面向鏡頭。
 * 平常寫「1P」；有人騎上去旁邊多一塊「2P」；被點到閃「請投幣」；晚上沒人騎就倒數「CONTINUE?」。
 * 牌子不掛在小螃蟹身上，拍照量大小時才不會把牌子也算成牠的身體。
 */
export type SignFace = '1P' | 'coin' | 'coin-off' | `${number}`;

/** 倒數從幾開始（一秒一個數字，數完 0 從頭來） */
const COUNT = 10;
/** 請投幣：閃多久、亮和暗各幾秒 */
const COIN_TIME = 2.7;
const BLINK = 0.3;
/** 牌子下緣離地多高；有人騎的時候讓開騎士的頭，兩塊各往旁邊站多遠（公尺） */
const UP = 2.5;
const UP_RIDDEN = 2.8;
const ASIDE = 0.52;
/** 兩塊並排時各縮小一點，手機直的畫面才放得下 */
const PAIRED = 0.82;
/** 上下飄多少、多快 */
const BOB = { by: 0.07, speed: 2.2 };
/** 離鏡頭這麼遠以後開始放大，全景才看得到；最多放大幾倍 */
const NEAR = 16;
const GROW_MAX = 3.6;
/** 全景時往鏡頭拉近幾公尺（看起來一樣大）：站到電玩館前面才不會被切掉一半，山還是擋得住 */
const PULL = 14;
/** 鏡頭貼這麼近就淡掉（騎在上面拍照時牌子就在頭頂），不擋畫面 */
const FADE = [1.3, 2.3] as const;

export class CrabSign {
  readonly root = new Group();
  private readonly one = new Plate('#ff5fa2');
  private readonly two = new Plate('#4fd8ff');
  private coin = '';
  private coinLeft = 0;
  private count = 0;
  private time = 0;
  /** 兩塊並排的程度：0 是只有 1P，1 是 2P 也站好了 */
  private pair = 0;

  /** crab 是小螃蟹的根物件，coin 是「請投幣」 */
  constructor(
    private readonly crab: Object3D,
    coin: string,
  ) {
    this.two.write('2P');
    this.root.add(this.one.sprite, this.two.sprite);
    this.setCoin(coin);
  }

  /** 「請投幣」跟著語言換 */
  setCoin(text: string): void {
    this.coin = text;
  }

  /** 被點到 */
  insertCoin(): void {
    this.coinLeft = COIN_TIME;
    this.count = 0;
  }

  /** 回到一開始的樣子（離開這一頁） */
  reset(): void {
    this.coinLeft = this.count = this.pair = 0;
  }

  /** ridden 是有人騎著。牌子的字變了就回傳 true（要重畫） */
  update(dt: number, camera: Camera, night: boolean, ridden: boolean, animate: boolean): boolean {
    this.coinLeft = Math.max(0, this.coinLeft - dt);
    const counting = night && !ridden && !this.coinLeft;
    this.count = counting && animate ? (this.count + dt) % COUNT : 0;
    if (animate) this.time += dt;
    this.pair = animate ? MathUtils.clamp(this.pair + (ridden ? dt : -dt) * 4, 0, 1) : +ridden;

    const face = signFace(this.coinLeft, this.count, counting, animate);
    const changed = this.one.write(
      face === '1P' ? '1P' : face === 'coin' ? this.coin : face === 'coin-off' ? '' : 'CONTINUE?',
      counting ? face : '',
    );
    this.place(camera);
    return changed;
  }

  private place(camera: Camera): void {
    const k = MathUtils.smoothstep(this.pair, 0, 1);
    this.crab.getWorldPosition(AT);
    const size = MathUtils.clamp(camera.position.distanceTo(AT) / NEAR, 1, GROW_MAX);
    AT.y += MathUtils.lerp(UP, UP_RIDDEN, k);
    RIGHT.setFromMatrixColumn(camera.matrixWorld, 0);
    [this.one, this.two].forEach(({ sprite }, i) => {
      const { position, material } = sprite;
      position.copy(AT).addScaledVector(RIGHT, (i ? ASIDE : -ASIDE) * k * size);
      position.y += Math.sin(this.time * BOB.speed + i * 1.4) * BOB.by * size;
      const far = camera.position.distanceTo(position);
      const closer = 1 - (PULL * (size - 1)) / (GROW_MAX - 1) / far;
      position.sub(camera.position).multiplyScalar(closer).add(camera.position);
      material.opacity = MathUtils.smoothstep(far, ...FADE);
      const grown = closer * size * (i ? k * PAIRED : MathUtils.lerp(1, PAIRED, k));
      sprite.visible = grown > 0.01 && material.opacity > 0.01;
      sprite.scale.set(WIDTH * grown, HEIGHT * grown, 1);
    });
  }
}

/** 現在牌子該寫什麼；數字是倒數剩幾 */
export function signFace(
  coinLeft: number,
  count: number,
  counting: boolean,
  animate: boolean,
): SignFace {
  if (coinLeft > 0) {
    const off = animate && Math.floor((COIN_TIME - coinLeft) / BLINK) % 2 === 1;
    return off ? 'coin-off' : 'coin';
  }
  return counting ? `${COUNT - 1 - Math.floor(count)}` : '1P';
}

const AT = new Vector3();
const RIGHT = new Vector3();

// ---------------------------------------------------------------- 畫牌子

/** 畫布（像素）和它在島上的大小（公尺）；牌子貼著畫布下緣，照字的寬度變寬變窄 */
const PIXELS = [512, 336] as const;
const WIDTH = 2.3;
const HEIGHT = (WIDTH * PIXELS[1]) / PIXELS[0];
/** 牌子底下的小箭頭、外框的粗細 */
const ARROW = 30;
const EDGE = 12;
const INK = '#1d1836';
const PAPER = '#fff8e7';

/** 一塊牌子：字變了才重畫 */
class Plate {
  readonly sprite: Sprite;
  private readonly pen: CanvasRenderingContext2D | null;
  private readonly map: CanvasTexture;
  private written: string | null = null;

  constructor(private readonly color: string) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = PIXELS;
    this.pen = canvas.getContext('2d');
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
    this.map.anisotropy = 4;
    const material = new SpriteMaterial({ map: this.map, depthWrite: false, toneMapped: false });
    this.sprite = new Sprite(material);
    this.sprite.center.set(0.5, 0);
  }

  /** digit 是底下那個大大的數字。字變了回傳 true */
  write(text: string, digit = ''): boolean {
    const key = `${text}/${digit}`;
    if (key === this.written) return false;
    this.written = key;
    if (this.pen) this.draw(this.pen, text, digit);
    this.map.needsUpdate = true;
    return true;
  }

  private draw(c: CanvasRenderingContext2D, text: string, digit: string): void {
    const [w, h] = PIXELS;
    const big = text.length <= 2;
    const wide = big && text ? 236 : w - EDGE * 2;
    const tall = digit ? 280 : big && text ? 176 : 150;
    const [x, y] = [(w - wide) / 2, h - ARROW - EDGE - tall];
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.roundRect(x, y, wide, tall, 30);
    c.moveTo(w / 2 - ARROW, y + tall - 1);
    c.lineTo(w / 2, y + tall + ARROW);
    c.lineTo(w / 2 + ARROW, y + tall - 1);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = EDGE * 2;
    c.strokeStyle = this.color;
    c.stroke();
    c.fillStyle = INK;
    c.fill();

    const mid = y + tall / 2;
    c.fillStyle = PAPER;
    if (digit) {
      dots(c, text, w / 2, y + 66, 8);
      c.fillStyle = this.color;
      dots(c, digit, w / 2, y + 186, 18);
    } else if (big) dots(c, text, w / 2, mid, 16);
    else if ([...text].every((s) => s in GLYPHS)) dots(c, text, w / 2, mid, 7);
    else {
      c.font = '900 84px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, w / 2, mid + 4, wide - 48);
    }
  }
}

/** 街機的點陣字：5×7 格，一列一個五位元的數字 */
const GLYPHS: Record<string, readonly number[]> = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '?': [14, 17, 1, 2, 4, 0, 4],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  C: [14, 17, 16, 16, 16, 17, 14],
  E: [31, 16, 16, 30, 16, 16, 31],
  I: [14, 4, 4, 4, 4, 4, 14],
  N: [17, 17, 25, 21, 19, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
};

/** 以 (x, y) 為中心寫一行點陣字，一格 px 像素 */
function dots(c: CanvasRenderingContext2D, text: string, x: number, y: number, px: number): void {
  const left = x - ((text.length * 6 - 1) * px) / 2;
  const top = y - 3.5 * px;
  [...text].forEach((s, i) =>
    GLYPHS[s]?.forEach((row, r) => {
      for (let col = 0; col < 5; col++)
        if (row & (16 >> col)) c.fillRect(left + (i * 6 + col) * px, top + r * px, px, px);
    }),
  );
}
