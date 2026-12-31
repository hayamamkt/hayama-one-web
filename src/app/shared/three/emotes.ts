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
import { puliuBubble } from './puliu-bubble';

/** 怪物頭上冒出來的小圖：嚇一跳、一滴汗、生氣、打呼、不說話 */
export type Emote = 'gasp' | 'sweat' | 'angry' | 'snore' | 'dots';

/** 噗溜被點到喊什麼：醒著、睡著（說夢話） */
export interface PuliuWords {
  readonly awake: string;
  readonly asleep: string;
}

const LIFE = 1.5;
/** 對話泡泡多高：至少幾公尺、離鏡頭越遠越大（距離的比例） */
const BUBBLE = { min: 0.62, byDistance: 0.028 };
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
  /** 對話泡泡的寬是高的幾倍；小圖沒有 */
  bubble?: number;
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
    this.pop(this.look(kind, 128, 128, DRAW[kind]), on, up);
  }

  /** 講話：漫畫的對話泡泡，尾巴尖端在離原點 up 公尺的地方。asleep 是夢話 */
  say(words: string, on: Object3D, up: number, asleep = false): void {
    const { width, height, tip, draw } = puliuBubble(words, asleep);
    const look = this.look(`${asleep}${words}`, width, height, draw);
    look.toneMapped = false; // 紙要白的，白天才不會灰灰的
    this.pop(look, on, up, width / height).center.set(...tip);
  }

  /** 全部收掉（離開這一頁） */
  clear(): void {
    this.drop(() => true);
  }

  private pop(look: SpriteMaterial, on: Object3D, up: number, bubble?: number): Sprite {
    this.drop((l) => l.on === on); // 一隻一次只冒一個，連點也不會疊成一串
    const sprite = new Sprite(look);
    sprite.renderOrder = 5;
    sprite.scale.setScalar(0.001);
    this.root.add(sprite);
    this.live.push({ sprite, bubble, on, up, t: 0 });
    return sprite;
  }

  /** 有東西在冒就回傳 true（要重畫） */
  update(dt: number, camera: Camera, animate: boolean): boolean {
    if (!this.live.length) return false;
    for (const l of this.live) {
      l.t += dt;
      l.on.getWorldPosition(AT);
      AT.y += l.up;
      const far = camera.position.distanceTo(AT);
      const pop = animate ? Math.min(1, l.t / 0.16) * Math.min(1, (LIFE - l.t) / 0.25) : 1;
      l.sprite.position.copy(AT);
      if (l.bubble) {
        const tall = Math.max(BUBBLE.min, far * BUBBLE.byDistance) * Math.max(0.01, pop);
        l.sprite.scale.set(tall * l.bubble, tall, 1);
        continue;
      }
      const size = Math.max(MIN_SIZE, far * BY_DISTANCE);
      const rise = animate ? 0.35 * Math.min(1, l.t / LIFE) : 0;
      l.sprite.position.y += size * (0.6 + rise);
      l.sprite.scale.setScalar(size * Math.max(0.01, pop));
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

const AT = new Vector3();
