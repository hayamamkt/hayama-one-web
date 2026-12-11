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
import { HOME_ISLAND, type RideIsland, type RideMode, rideModel } from '../../../core/site/ride';
import {
  type Foot,
  type Fork,
  type Rhythm,
  type RidePhase,
  RideScene,
  type Showcase,
} from './ride-scene';

/**
 * 騎腳踏車的 Angular 外殼：只在瀏覽器裡（@defer 之後）建立 canvas 和場景。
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
  readonly island = input.required<RideIsland>();
  /** 玩法（null 是還沒選，腳踏車停著） */
  readonly mode = input<RideMode | null>(null);
  readonly night = input(false);
  readonly outfit = input.required<Outfit>();
  /** 換裝面板打開時，騎士要讓出畫面的哪一邊 */
  readonly showcase = input<Showcase | null>(null);
  /** 拍過的打卡點：騎到不會硬停，改問要不要再拍一張 */
  readonly taken = input<readonly string[]>([]);

  readonly progress = output<number>();
  readonly phase = output<RidePhase>();
  readonly fork = output<Fork | null>();
  readonly speed = output<number>();
  /** 星星挑戰騎了幾秒；done 是全部吃完了 */
  readonly lap = output<{ seconds: number; done: boolean }>();
  /** 吃了幾顆星星、一共幾顆 */
  readonly stars = output<{ got: number; total: number }>();
  /** 停在打卡點取景（null 是拍完或不拍了） */
  readonly photo = output<string | null>();
  /** 前面有拍過的打卡點，可以再拍一張（null 是沒有） */
  readonly spotAhead = output<string | null>();
  /** 挑戰模式的節奏 */
  readonly rhythm = output<Rhythm>();
  /** 按快門拍到的照片 */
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
        const island = this.island();
        const scene = (this.scene = new RideScene(canvas, {
          island,
          model: rideModel(island),
          sail: island !== HOME_ISLAND,
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onProgress: (r) => this.progress.emit(r),
          onPhase: (p) => this.phase.emit(p),
          onFork: (f) => this.fork.emit(f),
          onSpeed: (kmh) => this.speed.emit(kmh),
          onLap: (seconds, done) => this.lap.emit({ seconds, done }),
          onStars: (got, total) => this.stars.emit({ got, total }),
          onPhoto: (spot) => this.photo.emit(spot),
          onSpotAhead: (spot) => this.spotAhead.emit(spot),
          onSnap: (spot, photo) => this.snap.emit({ spot, photo }),
          onRhythm: (r) => this.rhythm.emit(r),
        }));
        scene.setMode(this.mode());
        scene.setNight(this.night());
        scene.setOutfit(this.outfit());
        scene.setTaken(this.taken());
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
      const taken = this.taken();
      this.scene?.setTaken(taken);
    });
    effect(() => {
      const mode = this.showcase();
      this.scene?.setShowcase(mode);
    });
    effect(() => {
      const mode = this.mode();
      this.scene?.setMode(mode);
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

  /** 挑戰模式踩一腳 */
  stroke(foot: Foot): void {
    this.scene?.stroke(foot);
  }

  choose(index: number): void {
    this.scene?.choose(index);
  }

  skipIntro(): void {
    this.scene?.skipIntro();
  }

  shutter(): void {
    this.scene?.shutter();
  }

  skipPhoto(): void {
    this.scene?.skipPhoto();
  }

  wantPhoto(spot: string): void {
    this.scene?.wantPhoto(spot);
  }

  /** 從碼頭再出發：fresh 是重新開始（星星擺回去），不然是繼續找 */
  rideAgain(fresh = true): void {
    this.scene?.rideAgain(fresh);
  }
}
