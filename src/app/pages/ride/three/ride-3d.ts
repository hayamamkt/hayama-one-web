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
} from '@angular/core';
import type { Outfit } from '../../../core/site/outfit';
import { type Fork, type RidePhase, RideScene, type Showcase } from './ride-scene';

/**
 * 出海騎車的 Angular 外殼：只在瀏覽器裡（@defer 之後）建立 canvas 和場景。
 * 跟首頁的島不一樣，離開這頁就整個拆掉（下次出海重新載入）。
 * 畫面上的按鈕透過這裡的方法操作場景。
 */
@Component({
  selector: 'app-ride-3d',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<canvas aria-hidden="true"></canvas>',
  styles: `
    :host {
      display: block;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }
  `,
})
export class Ride3d {
  readonly island = input.required<string>();
  readonly night = input(false);
  readonly outfit = input.required<Outfit>();
  /** 換裝面板打開時，騎士要讓出畫面的哪一邊 */
  readonly showcase = input<Showcase | null>(null);

  readonly progress = output<number>();
  readonly phase = output<RidePhase>();
  readonly fork = output<Fork | null>();
  readonly speed = output<number>();
  /** 這一圈騎了幾秒；done 是騎回碼頭了 */
  readonly lap = output<{ seconds: number; done: boolean }>();
  /** 騎到打卡點拍到的照片 */
  readonly snap = output<{ spot: string; photo: HTMLCanvasElement }>();
  /** 模型載好、開始畫了 */
  readonly ready = output<void>();
  readonly failed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private scene: RideScene | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(async () => {
      const canvas = this.host.querySelector('canvas')!;
      try {
        const scene = (this.scene = new RideScene(canvas, {
          island: this.island(),
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onProgress: (r) => this.progress.emit(r),
          onPhase: (p) => this.phase.emit(p),
          onFork: (f) => this.fork.emit(f),
          onSpeed: (kmh) => this.speed.emit(kmh),
          onLap: (seconds, done) => this.lap.emit({ seconds, done }),
          onSnap: (spot, photo) => this.snap.emit({ spot, photo }),
        }));
        scene.setNight(this.night());
        scene.setOutfit(this.outfit());
        await scene.load();
        if (this.scene !== scene) return; // 載入途中已經離開這頁
        const observer = new ResizeObserver(() => scene.resize());
        observer.observe(canvas);
        destroyRef.onDestroy(() => observer.disconnect());
        this.ready.emit();
      } catch (err) {
        console.warn('出海騎車的 3D 場景建立失敗', err);
        this.failed.emit();
      }
    });
    effect(() => {
      const night = this.night();
      this.scene?.setNight(night);
    });
    effect(() => {
      const outfit = this.outfit();
      this.scene?.setOutfit(outfit);
    });
    effect(() => {
      const mode = this.showcase();
      this.scene?.setShowcase(mode);
    });
    destroyRef.onDestroy(() => {
      this.scene?.dispose();
      this.scene = null;
    });
  }

  setPedal(on: boolean): void {
    this.scene?.setPedal(on);
  }

  setBrake(on: boolean): void {
    this.scene?.setBrake(on);
  }

  choose(index: number): void {
    this.scene?.choose(index);
  }

  skipIntro(): void {
    this.scene?.skipIntro();
  }

  rideAgain(): void {
    this.scene?.rideAgain();
  }
}
