import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three';
import { sealedB } from '../../core/site/koko';
import { charmMaterial, CHARMS, loadCharm } from '../../pages/ride/three/charm-models';

const FOV = 18;
const MAX_PIXEL_RATIO = 2;
/** 拖曳一個像素、按一下方向鍵轉幾弧度 */
const DRAG = 0.011;
const NUDGE = 0.25;
/** 沒人碰的時候自己慢慢轉（弧度／秒）；放手後多快停下來 */
const IDLE = 0.6;
const FRICTION = 3.2;
/** 只有圖的吊飾：同一張圖疊幾層、疊多厚，側面才看得到厚度 */
const LAYERS = 14;
const THICK = 0.05;

const RIGHT = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** 可以轉著看的吊飾（three.js）。有人拿起來才載入，放回去就把顯示卡的東西全部還掉 */
@Component({
  selector: 'app-charm-spin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas
    #canvas
    tabindex="0"
    role="img"
    [attr.aria-label]="label()"
    (pointerdown)="grab($event)"
    (pointermove)="drag($event)"
    (pointerup)="release($event)"
    (pointercancel)="release($event)"
    (keydown)="nudge($event)"
  ></canvas>`,
  styles: `
    :host {
      display: block;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: 24px;
      cursor: grab;
      touch-action: none;
    }
    canvas:active {
      cursor: grabbing;
    }
  `,
})
export class CharmSpin {
  readonly charm = input.required<string>();
  readonly label = input('');
  /** 第一格畫好了，可以把底下的平面圖收起來 */
  readonly ready = output();
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly pivot = new Group();
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 20);
  private renderer: WebGLRenderer | null = null;
  /** 轉多快（弧度／秒）：x 是上下、y 是左右 */
  private readonly speed = { x: 0, y: 0 };
  private held: { id: number; x: number; y: number; at: number } | null = null;
  private touched = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private last = 0;
  private gone = false;

  constructor() {
    afterNextRender(() => void this.start());
    inject(DestroyRef).onDestroy(() => this.dispose());
  }

  private async start(): Promise<void> {
    const model = await loadModel(this.charm()).catch((err: unknown) => {
      console.warn('吊飾拿不起來', err); // 平面圖還在，照樣看得到
      return null;
    });
    if (!model) return;
    this.pivot.add(model);
    if (this.gone) return this.dispose();

    const box = new Box3().setFromObject(model);
    model.position.sub(box.getCenter(new Vector3()));
    const sun = new DirectionalLight('#ffe1b8', 2.6);
    sun.position.set(1.5, 3, 4);
    this.scene.add(this.pivot, new HemisphereLight('#fff4e0', '#7fb0b0', 1.7), sun);
    // 轉到哪個角度都不會跑出畫面
    const radius = box.getSize(new Vector3()).length() / 2;
    this.camera.position.z = radius / Math.sin((FOV * Math.PI) / 360);

    const canvas = this.canvas().nativeElement;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    this.camera.aspect = canvas.clientWidth / canvas.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setAnimationLoop(this.tick);
    this.tick(performance.now());
    this.ready.emit();
  }

  private readonly tick = (now: number): void => {
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!this.touched) this.turn(0, IDLE * dt);
    else if (!this.held) {
      this.turn(this.speed.x * dt, this.speed.y * dt);
      const slow = Math.exp(-dt * FRICTION);
      this.speed.x *= slow;
      this.speed.y *= slow;
    }
    this.renderer!.render(this.scene, this.camera);
  };

  /** 照畫面的上下左右轉，不管現在轉到哪一面，手往哪裡拖就往哪裡轉 */
  private turn(x: number, y: number): void {
    const q = new Quaternion().setFromAxisAngle(UP, y);
    this.pivot.quaternion.premultiply(q).premultiply(q.setFromAxisAngle(RIGHT, x)).normalize();
  }

  protected grab(e: PointerEvent): void {
    if (this.held) return;
    this.touched = true;
    this.speed.x = this.speed.y = 0;
    this.held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
    this.canvas().nativeElement.setPointerCapture(e.pointerId);
  }

  protected drag(e: PointerEvent): void {
    const { held } = this;
    if (held?.id !== e.pointerId) return;
    const x = (e.clientY - held.y) * DRAG;
    const y = (e.clientX - held.x) * DRAG;
    const dt = Math.max(0.008, (e.timeStamp - held.at) / 1000);
    this.turn(x, y);
    this.speed.x = x / dt;
    this.speed.y = y / dt;
    this.held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
  }

  protected release(e: PointerEvent): void {
    if (this.held?.id !== e.pointerId) return;
    // 停了一下才放手：不要再滑出去
    if (e.timeStamp - this.held.at > 80) this.speed.x = this.speed.y = 0;
    this.held = null;
  }

  protected nudge(e: KeyboardEvent): void {
    const by = {
      ArrowLeft: [0, -NUDGE],
      ArrowRight: [0, NUDGE],
      ArrowUp: [-NUDGE, 0],
      ArrowDown: [NUDGE, 0],
    }[e.key];
    if (!by) return;
    e.preventDefault();
    this.touched = true;
    this.turn(by[0]!, by[1]!);
  }

  private dispose(): void {
    this.gone = true;
    this.pivot.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      const m = o.material as Material & { map?: { dispose(): void } | null };
      m.map?.dispose();
      m.dispose();
    });
    this.renderer?.setAnimationLoop(null);
    this.renderer?.dispose();
    this.renderer?.forceContextLoss(); // 手機同時能開的 3D 畫布很少，馬上還掉
    this.renderer = null;
  }
}

async function loadModel(id: string): Promise<Group> {
  const group = new Group();
  const spec = CHARMS.find((c) => c.id === id);
  if (spec) {
    const { solid, skin } = await loadCharm(spec);
    group.add(new Mesh(solid, charmMaterial()));
    if (skin) group.add(new Mesh(skin.geometry, skin.material));
    return group;
  }
  // 沒有模型、只有一張圖的：疊成一片有厚度的牌子
  const map = await new TextureLoader().loadAsync((await sealedB()).image);
  map.colorSpace = SRGBColorSpace;
  const plane = new PlaneGeometry(0.7, 0.7);
  const paper = new MeshBasicMaterial({
    map,
    side: DoubleSide,
    alphaTest: 0.5,
    toneMapped: false,
  });
  for (let i = 0; i < LAYERS; i++) {
    const layer = new Mesh(plane, paper);
    layer.position.z = (i / (LAYERS - 1) - 0.5) * THICK;
    group.add(layer);
  }
  return group;
}
