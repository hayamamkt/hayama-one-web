import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { Hour } from '../../../core/site/daylight';
import type { BuildingId } from '../../../core/site/island';
import { rideMemory } from '../../ride/ride-memory';
import { islandMemory } from '../island-memory';
import { I18n } from '../../../core/i18n/i18n';
import { DragonTag } from '../../../shared/dragon/dragon-tag';
import { tryTwice, watchCanvas } from '../../../shared/three/canvas-care';
import { Sfx } from '../../../shared/sfx/sfx';
import { Anchors, Cover, IslandData, IslandScene, IslandSceneHandlers, View } from './island-scene';

/**
 * 載好的 3D 島（含它的 canvas）。換頁離開首頁時只暫停，回來時把 canvas 接回去繼續畫，
 * 不用重新載入模型，也不會先擋著載入畫面
 */
let warm: { scene: IslandScene; canvas: HTMLCanvasElement; data: IslandData } | null = null;

const dropWarm = (): void => {
  warm?.scene.dispose();
  warm?.canvas.remove();
  warm = islandMemory.data = islandMemory.alive = null;
};

/**
 * 3D 島的 Angular 外殼。只在瀏覽器裡（@defer 之後）建立；
 * WebGL 建不起來、或模型載入失敗（試過兩次），就送出 failed，首頁改放靜態圖。
 */
@Component({
  selector: 'app-island-3d',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // canvas 是程式建立、會跨頁面重複使用的，樣式不能靠元件封裝的屬性
  encapsulation: ViewEncapsulation.None,
  imports: [DragonTag],
  template: `<app-dragon-tag (follow)="followDragon()" />`,
  styles: `
    app-island-3d {
      display: block;
    }
    app-island-3d canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
      cursor: grab;
    }
  `,
})
export class Island3d {
  readonly hour = input<Hour>('day');
  readonly selected = input<BuildingId | null>(null);
  /** 出海：變成 true 時小帆船開走，開遠了送出 departed */
  readonly depart = input(false);
  /** 左下角的卡片蓋住哪裡：鏡頭把選到的建築、剛上島時的碼頭讓出來 */
  readonly cover = input<Cover>({ height: 0, right: 0 });

  /** 部屋的信箱有沒有沒拆的信；null 是信箱還沒開張 */
  readonly mail = input<boolean | null>(null);

  /** 點到建築送出它的 id；點到空地送出 null（取消選取） */
  readonly pick = output<BuildingId | null>();
  readonly anchors = output<Anchors>();
  readonly view = output<View>();
  /** 島的模型下載進度（0～1），給載入畫面用 */
  readonly progress = output<number>();
  /** 模型載好、第一格畫出來了；附上島的資料給小地圖 */
  readonly ready = output<IslandData>();
  readonly failed = output<void>();
  /** 畫布被手機收走了，正在重蓋（蓋好會再送一次 ready） */
  readonly lost = output<void>();
  readonly departed = output<void>();
  /** 開始跟著龍飛、飛回來了 */
  readonly aloft = output<boolean>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private scene: IslandScene | null = null;
  /** 這個元件已經拆掉了；不再看著畫布的大小和死活 */
  private gone = false;
  private release: () => void = () => {};
  private readonly tag = viewChild.required(DragonTag);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const sfx = inject(Sfx);
    const i18n = inject(I18n);
    const handlers: IslandSceneHandlers = {
      onPick: (id) => this.pick.emit(id),
      onAnchors: (a) => this.anchors.emit(a),
      onView: (v) => this.view.emit(v),
      onDragon: (spot) => this.tag().place(spot),
      onAloft: (on) => this.aloft.emit(on),
      onPuliu: (asleep) => sfx.play(asleep ? 'puliuAsleep' : 'puliu'),
    };
    const dress = (scene: IslandScene) => {
      scene.setHour(this.hour());
      scene.setSelected(this.selected());
      scene.setCover(this.cover());
      scene.setMailWord(i18n.t().mailbox.badge);
      scene.setMail(this.mail());
      scene.setStallSign(i18n.t().ride.plaza.stall);
      scene.setCrabCoin(i18n.t().ride.crab.coin);
      scene.setPuliu(i18n.t().island.puliu);
    };
    /** 蓋一座新的，或接上留著的那座 */
    const open = async () => {
      if (this.gone) throw new Error('已經離開這頁');
      if (warm && !warm.scene.alive) dropWarm();
      if (warm) {
        const { scene, canvas } = warm;
        this.host.prepend(canvas);
        this.scene = scene;
        dress(scene);
        scene.resume(handlers);
        return warm;
      }
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      this.host.prepend(canvas);
      try {
        const scene = (this.scene = new IslandScene(canvas, {
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onProgress: (ratio) => this.progress.emit(ratio),
          audio: () => (sfx.on() && sfx.awake() ? sfx.output() : null),
          ...handlers,
        }));
        dress(scene);
        return { scene, canvas, data: await scene.load() };
      } catch (err) {
        this.scene?.dispose();
        this.scene = null;
        canvas.remove();
        throw err;
      }
    };
    const start = async () => {
      try {
        const kept = await tryTwice(open, () => rideMemory.drop());
        const { scene, canvas, data } = kept;
        if (this.scene !== scene) return; // 載入途中元件已經被拆掉
        warm = kept;
        islandMemory.data = data;
        islandMemory.alive = () => scene.alive;
        islandMemory.drop = dropWarm;
        const observer = new ResizeObserver(() => scene.resize());
        observer.observe(canvas);
        const unwatch = watchCanvas(canvas, () => {
          // 手機把畫布收走又不還：重蓋一座
          letGo();
          this.scene = null;
          dropWarm();
          this.lost.emit();
          void start();
        });
        const letGo = () => (observer.disconnect(), unwatch());
        this.release = letGo;
        this.ready.emit(data);
      } catch (err) {
        if (this.gone) return;
        console.warn('3D 島建立失敗，改用靜態圖', err);
        this.failed.emit();
      }
    };
    afterNextRender(() => void start());

    // 先讀 signal 再判斷 scene，effect 才會一直追蹤它們（scene 建好前也要追蹤）
    effect(() => {
      const hour = this.hour();
      this.scene?.setHour(hour);
    });
    effect(() => {
      const id = this.selected();
      this.scene?.setSelected(id);
    });
    effect(() => {
      const cover = this.cover();
      this.scene?.setCover(cover);
    });
    effect(() => {
      const words = i18n.t().ride.plaza.stall;
      this.scene?.setStallSign(words);
    });
    effect(() => {
      const word = i18n.t().mailbox.badge;
      this.scene?.setMailWord(word);
    });
    effect(() => {
      const mail = this.mail();
      this.scene?.setMail(mail);
    });
    effect(() => {
      const coin = i18n.t().ride.crab.coin;
      this.scene?.setCrabCoin(coin);
    });
    effect(() => {
      const words = i18n.t().island.puliu;
      this.scene?.setPuliu(words);
    });
    effect(() => {
      if (!this.depart()) return;
      const scene = this.scene;
      if (!scene) return this.departed.emit();
      void scene.depart().then(() => this.departed.emit());
    });
    destroyRef.onDestroy(() => {
      this.gone = true;
      this.release();
      if (this.scene && this.scene === warm?.scene) this.scene.pause();
      else this.scene?.dispose();
      this.scene = null;
    });
  }

  /** 鏡頭跟著龍飛、下車 */
  followDragon(): void {
    this.scene?.followDragon();
  }

  leaveDragon(): void {
    this.scene?.leaveDragon();
  }
}
