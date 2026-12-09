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
import { Anchors, IslandScene } from './island-scene';

/**
 * 3D 島的 Angular 外殼。只在瀏覽器裡（@defer 之後）建立；
 * WebGL 建不起來就送出 failed，首頁會繼續用 SVG 插畫。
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
  readonly ready = output<void>();
  readonly failed = output<void>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private scene: IslandScene | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      try {
        this.scene = new IslandScene(canvas, {
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onPick: (id) => this.pick.emit(id),
          onAnchors: (a) => this.anchors.emit(a),
        });
      } catch (err) {
        console.warn('3D 島建立失敗，改用插畫版', err);
        this.failed.emit();
        return;
      }
      this.scene.setNight(this.night());
      this.scene.setSelected(this.selected());
      const observer = new ResizeObserver(() => this.scene?.resize());
      observer.observe(canvas);
      destroyRef.onDestroy(() => observer.disconnect());
      this.ready.emit();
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
    destroyRef.onDestroy(() => this.scene?.dispose());
  }
}
