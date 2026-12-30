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
import { islandMemory } from '../island-memory';
import { I18n } from '../../../core/i18n/i18n';
import { DragonTag } from '../../../shared/dragon/dragon-tag';
import { Sfx } from '../../../shared/sfx/sfx';
import { Anchors, IslandData, IslandScene, IslandSceneHandlers, View } from './island-scene';

/**
 * 載好的 3D 島（含它的 canvas）。換頁離開首頁時只暫停，回來時把 canvas 接回去繼續畫，
 * 不用重新載入模型，也不會先閃一下插畫版
 */
let warm: { scene: IslandScene; canvas: HTMLCanvasElement; data: IslandData } | null = null;

/**
 * 3D 島的 Angular 外殼。只在瀏覽器裡（@defer 之後）建立；
 * WebGL 建不起來、或模型載入失敗，就送出 failed，首頁會繼續用 SVG 插畫。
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
  /** 畫面底下被卡片蓋住幾 px：直向畫面選到建築時，鏡頭把它放在卡片上面那塊的正中間 */
  readonly cover = input(0);

  /** 點到建築送出它的 id；點到空地送出 null（取消選取） */
  readonly pick = output<BuildingId | null>();
  readonly anchors = output<Anchors>();
  readonly view = output<View>();
  /** 島的模型下載進度（0～1），給載入畫面用 */
  readonly progress = output<number>();
  /** 模型載好、第一格畫出來了；附上島的資料給小地圖 */
  readonly ready = output<IslandData>();
  readonly failed = output<void>();
  readonly departed = output<void>();
  /** 開始跟著龍飛、飛回來了 */
  readonly aloft = output<boolean>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private scene: IslandScene | null = null;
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
    };
    const watchSize = (scene: IslandScene, canvas: HTMLCanvasElement) => {
      const observer = new ResizeObserver(() => scene.resize());
      observer.observe(canvas);
      destroyRef.onDestroy(() => observer.disconnect());
    };

    afterNextRender(async () => {
      if (warm) {
        const { scene, canvas, data } = warm;
        this.host.append(canvas);
        this.scene = scene;
        scene.setHour(this.hour());
        scene.setSelected(this.selected());
        scene.setCover(this.cover());
        scene.resume(handlers);
        watchSize(scene, canvas);
        this.ready.emit(data);
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      this.host.append(canvas);
      try {
        const scene = (this.scene = new IslandScene(canvas, {
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          stallSign: i18n.t().ride.plaza.stall,
          onProgress: (ratio) => this.progress.emit(ratio),
          audio: () => (sfx.on() && sfx.awake() ? sfx.output() : null),
          ...handlers,
        }));
        scene.setHour(this.hour());
        scene.setSelected(this.selected());
        scene.setCover(this.cover());
        const data = await scene.load();
        if (this.scene !== scene) return; // 載入途中元件已經被拆掉
        warm = { scene, canvas, data };
        islandMemory.data = data;
        watchSize(scene, canvas);
        this.ready.emit(data);
      } catch (err) {
        console.warn('3D 島建立失敗，改用插畫版', err);
        this.failed.emit();
      }
    });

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
      const px = this.cover();
      this.scene?.setCover(px);
    });
    effect(() => {
      if (!this.depart()) return;
      const scene = this.scene;
      if (!scene) return this.departed.emit();
      void scene.depart().then(() => this.departed.emit());
    });
    destroyRef.onDestroy(() => {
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
