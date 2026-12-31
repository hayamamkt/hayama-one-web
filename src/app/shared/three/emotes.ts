import {
  type Camera,
  CanvasTexture,
  Group,
  Object3D,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';

/** 怪物頭上冒出來的小圖：嚇一跳、一滴汗、生氣、打呼、不說話 */
export type Emote = 'gasp' | 'sweat' | 'angry' | 'snore' | 'dots';

/** 噗溜被點到喊什麼：醒著、睡著（說夢話） */
export interface PuliuWords {
  readonly awake: string;
  readonly asleep: string;
}

const LIFE = 1.5;
/** 字的畫布（像素）、比小圖高多少 */
const WORD = { width: 512, height: 160, font: 112 };
const WORD_TALL = 1.15;
/** 離鏡頭越遠放得越大（距離的比例），全景也看得到；至少多大（公尺） */
const BY_DISTANCE = 0.024;
const MIN_SIZE = 0.8;

type Pen = CanvasRenderingContext2D;
const DRAW: Record<Emote, (g: Pen) => void> = {
  gasp: (g) => {
    g.fillStyle = '#ffd23f';
    for (const [x, y, a] of [
      [38, 66, -0.42],
      [64, 58, 0],
      [90, 66, 0.42],
    ]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.roundRect(-8, -40, 16, 62, 8);
      g.stroke();
      g.fill();
      g.restore();
    }
  },
  sweat: (g) => {
    g.fillStyle = '#6cc7f5';
    g.beginPath();
    g.moveTo(64, 14);
    g.bezierCurveTo(76, 44, 98, 58, 98, 80);
    g.arc(64, 80, 34, 0, Math.PI);
    g.bezierCurveTo(30, 58, 52, 44, 64, 14);
    g.stroke();
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(50, 82, 7, 13, 0.4, 0, 7);
    g.fill();
  },
  angry: (g) => {
    g.lineCap = 'round';
    const arcs = () => {
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        g.beginPath();
        g.moveTo(64 + sx * 14, 64 + sy * 44);
        g.quadraticCurveTo(64 + sx * 14, 64 + sy * 14, 64 + sx * 44, 64 + sy * 14);
        g.stroke();
      }
    };
    g.lineWidth = 26;
    arcs();
    g.strokeStyle = '#f0483e';
    g.lineWidth = 14;
    arcs();
  },
  snore: (g) => {
    g.font = 'bold 104px sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 12;
    g.fillStyle = '#fff';
    g.strokeText('Z', 64, 102);
    g.fillText('Z', 64, 102);
  },
  dots: (g) => {
    g.fillStyle = '#fff';
    for (const x of [28, 64, 100]) {
      g.beginPath();
      g.arc(x, 64, 11, 0, 7);
      g.stroke();
      g.fill();
    }
  },
};

interface Live {
  sprite: Sprite;
  /** 寬、高是小圖的幾倍 */
  shape: readonly [number, number];
  on: Object3D;
  up: number;
  t: number;
}

/** 冒小圖：跟著怪物走，往上飄一點再不見。減少動態效果時停在原地，時間到就收掉 */
export class Emotes {
  readonly root = new Group();
  private live: Live[] = [];
  private readonly looks = new Map<string, SpriteMaterial>();

  /** @param up 從怪物的原點往上多高（公尺） */
  show(kind: Emote, on: Object3D, up: number): void {
    this.pop(this.look(kind, 128, 128, DRAW[kind]), [1, 1], on, up);
  }

  /** 冒出一句話（一兩個字的那種） */
  say(words: string, on: Object3D, up: number): void {
    const { width, height } = WORD;
    const look = this.look(`「${words}`, width, height, (g) => write(g, words));
    this.pop(look, [(WORD_TALL * width) / height, WORD_TALL], on, up);
  }

  /** 全部收掉（離開這一頁） */
  clear(): void {
    this.drop(() => true);
  }

  private pop(look: SpriteMaterial, shape: Live['shape'], on: Object3D, up: number): void {
    this.drop((l) => l.on === on); // 一隻一次只冒一個，連點也不會疊成一串
    const sprite = new Sprite(look);
    sprite.renderOrder = 5;
    sprite.scale.setScalar(0.001);
    this.root.add(sprite);
    this.live.push({ sprite, shape, on, up, t: 0 });
  }

  /** 有東西在冒就回傳 true（要重畫） */
  update(dt: number, camera: Camera, animate: boolean): boolean {
    if (!this.live.length) return false;
    for (const l of this.live) {
      l.t += dt;
      l.on.getWorldPosition(AT);
      AT.y += l.up;
      const size = Math.max(MIN_SIZE, camera.position.distanceTo(AT) * BY_DISTANCE);
      const pop = animate ? Math.min(1, l.t / 0.16) * Math.min(1, (LIFE - l.t) / 0.25) : 1;
      const rise = animate ? 0.35 * Math.min(1, l.t / LIFE) : 0;
      l.sprite.position.copy(AT);
      l.sprite.position.y += size * (0.6 + rise);
      const grown = size * Math.max(0.01, pop);
      l.sprite.scale.set(grown * l.shape[0], grown * l.shape[1], 1);
    }
    this.drop((l) => l.t >= LIFE);
    return true;
  }

  private drop(gone: (l: Live) => boolean): void {
    this.live = this.live.filter((l) => {
      if (!gone(l)) return true;
      l.sprite.removeFromParent();
      return false;
    });
  }

  private look(key: string, width: number, height: number, draw: (g: Pen) => void): SpriteMaterial {
    let m = this.looks.get(key);
    if (!m) {
      const c = document.createElement('canvas');
      [c.width, c.height] = [width, height];
      const g = c.getContext('2d')!;
      g.strokeStyle = '#2e2c39';
      g.lineWidth = 12;
      g.lineJoin = 'round';
      draw(g);
      const map = new CanvasTexture(c);
      map.colorSpace = SRGBColorSpace;
      // 樹和房子擋不住：全景時怪物很小，小圖要看得到
      m = new SpriteMaterial({ map, depthTest: false, depthWrite: false, fog: false });
      this.looks.set(key, m);
    }
    return m;
  }
}

/** 白字粗黑邊，跟小圖同一套；太長就縮小 */
function write(g: Pen, words: string): void {
  const { width, height, font } = WORD;
  const face = (px: number) => `900 ${px}px 'Noto Sans TC', 'Noto Sans JP', system-ui, sans-serif`;
  g.font = face(font);
  g.font = face(font * Math.min(1, (width - 40) / g.measureText(words).width));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 24;
  g.fillStyle = '#fff';
  g.strokeText(words, width / 2, height / 2 + 4);
  g.fillText(words, width / 2, height / 2 + 4);
}

const AT = new Vector3();
