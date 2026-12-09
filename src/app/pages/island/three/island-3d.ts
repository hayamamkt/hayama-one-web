import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { BuildingId } from '../../../core/site/island';
import { Anchors, IslandData, IslandScene, View } from './island-scene';

/**
 * 3D 島的 Angular 外殼。只在瀏覽器裡（@defer 之後）建立；
 * WebGL 建不起來、或模型載入失敗，就送出 failed，首頁會繼續用 SVG 插畫。
 */
@Component({
  selector: 'app-island-3d',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas #canvas aria-hidden="true"></canvas>',
  styles: `
    :host {
      display: block;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
      cursor: grab;
    }
  `,
})
export class Island3d {
  readonly night = input(false);
  readonly selected = input.required<BuildingId>();

  readonly pick = output<BuildingId>();
  readonly anchors = output<Anchors>();
  readonly view = output<View>();
  /** 模型載好、第一格畫出來了；附上島的資料給小地圖 */
  readonly ready = output<IslandData>();
  readonly failed = output<void>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private scene: IslandScene | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(async () => {
      const canvas = this.canvas().nativeElement;
      try {
        const scene = (this.scene = new IslandScene(canvas, {
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onPick: (id) => this.pick.emit(id),
          onAnchors: (a) => this.anchors.emit(a),
          onView: (v) => this.view.emit(v),
        }));
        scene.setNight(this.night());
        scene.setSelected(this.selected());
        const data = await scene.load();
        if (this.scene !== scene) return; // 載入途中元件已經被拆掉
        const observer = new ResizeObserver(() => scene.resize());
        observer.observe(canvas);
        destroyRef.onDestroy(() => observer.disconnect());
        this.ready.emit(data);
      } catch (err) {
        console.warn('3D 島建立失敗，改用插畫版', err);
        this.failed.emit();
      }
    });

    // 先讀 signal 再判斷 scene，effect 才會一直追蹤它們（scene 建好前也要追蹤）
    effect(() => {
      const night = this.night();
      this.scene?.setNight(night);
    });
    effect(() => {
      const id = this.selected();
      this.scene?.setSelected(id);
    });
    destroyRef.onDestroy(() => {
      this.scene?.dispose();
      this.scene = null;
    });
  }
}
