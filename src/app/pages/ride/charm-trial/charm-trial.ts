import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Sfx } from '../../../shared/sfx/sfx';
import { CHARMS } from '../three/charm-models';
import { CHARM_SLOTS, type CharmRack } from '../three/charm-rack';
import { samplePlates } from './sample-plates';

/**
 * 吊飾架的試做面板（網址加 ?charms=1 才會出現）：假的「拿照片換吊飾」、近看、掛滿 36 個、量順不順。
 * 只給試做的時候看，不接資料庫也不記錄，重新整理就歸零，所以只寫中文。
 */
@Component({
  selector: 'app-charm-trial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="fps">
      每秒 <b>{{ fps() || '…' }}</b> 格<small>最慢一格 {{ worst() }} 毫秒</small>
    </p>
    <div class="row">
      <button type="button" class="main" [disabled]="hung() >= slots" (click)="swap()">
        📷 換吊飾
      </button>
    </div>
    <div class="row">
      <button type="button" [attr.aria-pressed]="!!close()" [disabled]="!hung()" (click)="next()">
        🔍 {{ close() ?? '近看' }}
      </button>
      @if (close()) {
        <button type="button" (click)="leave()">退回</button>
      }
    </div>
    <div class="row">
      @for (n of [0, 6, slots]; track n) {
        <button type="button" [attr.aria-pressed]="hung() === n" (click)="show(n)">
          {{ n }} 隻
        </button>
      }
    </div>
  `,
  styleUrl: './charm-trial.css',
  // 按完就放掉焦點，不然接著按空白鍵踩踏板會變成又按一次按鈕
  host: { '(click)': 'blur($event)' },
})
export class CharmTrial {
  /** 場景裡的吊飾架（還沒載好是 null） */
  readonly rack = input.required<() => CharmRack | null>();
  /** 鏡頭湊過去看第幾個（null 是退回來） */
  readonly closeUp = output<number | null>();

  protected readonly slots = CHARM_SLOTS;
  protected readonly hung = signal(CHARMS.length);
  /** 正在近看誰 */
  protected readonly close = signal<string | null>(null);
  private looking = -1;
  protected readonly fps = signal(0);
  protected readonly worst = signal(0);
  private readonly sfx = inject(Sfx);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      let last = 0;
      let since = 0;
      let frames = 0;
      let slowest = 0;
      let id = requestAnimationFrame(function tick(this: void, now: number) {
        step(now);
        id = requestAnimationFrame(tick);
      });
      // 每兩秒結算一次平均和最慢的一格
      const step = (now: number) => {
        if (last) slowest = Math.max(slowest, now - last);
        last = now;
        since ||= now;
        frames++;
        if (now - since < 2000) return;
        this.fps.set(Math.round(((frames - 1) * 1000) / (now - since)));
        this.worst.set(Math.round(slowest));
        [since, frames, slowest] = [now, 1, 0];
      };
      destroyRef.onDestroy(() => cancelAnimationFrame(id));
    });
  }

  protected blur(e: Event): void {
    (e.target as HTMLElement).closest('button')?.blur();
  }

  protected show(n: number): void {
    this.rack()()?.setPlates(samplePlates(n));
    this.hung.set(n);
    if (this.looking >= n) this.leave();
  }

  /** 假裝拿一張照片換到一隻 */
  protected swap(): void {
    if (this.hung() >= CHARM_SLOTS) return;
    this.show(this.hung() + 1);
    this.sfx.play('card');
  }

  /** 近看：每按一次換下一種，看完一輪從頭來 */
  protected next(): void {
    const rack = this.rack()();
    if (!rack || !this.hung()) return;
    this.looking = (this.looking + 1) % Math.min(this.hung(), CHARMS.length);
    this.close.set(rack.nameOf(this.looking));
    this.closeUp.emit(this.looking);
  }

  protected leave(): void {
    this.looking = -1;
    this.close.set(null);
    this.closeUp.emit(null);
  }
}
