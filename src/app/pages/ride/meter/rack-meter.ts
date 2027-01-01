import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { CHARMS } from '../../../core/site/charms';
import type { Plate } from '../../../core/site/visitors';

/** 掛滿的樣子：12 塊、每塊 3 個 */
const FULL: readonly Plate[] = Array.from({ length: 12 }, (_, i) => ({
  initials: `P${String(i + 1).padStart(2, '0')}`,
  seconds: 90 + i * 7.3,
  charms: [0, 1, 2].map((k) => CHARMS[(i + k * 2) % CHARMS.length]!.id),
}));

/**
 * 量順不順的小面板（網址加 ?fps=1 才會出現）：每秒幾格、最慢一格多久，
 * 吊飾架可以切成空的、掛滿、真的資料。只給調效能的時候看，所以只寫中文。
 */
@Component({
  selector: 'app-rack-meter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p>
      每秒 <b>{{ fps() || '…' }}</b> 格<small>最慢一格 {{ worst() }} 毫秒</small>
    </p>
    @for (o of options; track o.label) {
      <button type="button" [attr.aria-pressed]="now() === o.label" (click)="pick(o, $event)">
        {{ o.label }}
      </button>
    }
  `,
  styles: `
    :host {
      position: absolute;
      left: max(10px, env(safe-area-inset-left));
      top: calc(max(16px, env(safe-area-inset-top)) + 130px);
      z-index: 2;
      display: grid;
      gap: 6px;
      padding: 10px;
      border-radius: 16px;
      background: var(--paper);
      color: var(--ink);
      font-size: 13px;
    }
    p {
      margin: 0;
    }
    b {
      font-size: 18px;
    }
    small {
      display: block;
    }
    button {
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid rgb(var(--ink-rgb) / 0.3);
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 700;
    }
    button[aria-pressed='true'] {
      outline: 2px solid var(--siroll-500);
    }
  `,
})
export class RackMeter {
  /** null 是換回真的資料 */
  readonly plates = output<readonly Plate[] | null>();
  protected readonly options = [
    { label: '真的資料', plates: null },
    { label: '空架子', plates: [] },
    { label: '掛滿', plates: FULL },
  ];
  protected readonly now = signal('真的資料');
  protected readonly fps = signal(0);
  protected readonly worst = signal(0);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      let [last, since, frames, slowest] = [0, 0, 0, 0];
      // 每兩秒結算一次平均和最慢的一格
      const tick = (now: number): void => {
        id = requestAnimationFrame(tick);
        if (last) slowest = Math.max(slowest, now - last);
        last = now;
        since ||= now;
        frames++;
        if (now - since < 2000) return;
        this.fps.set(Math.round(((frames - 1) * 1000) / (now - since)));
        this.worst.set(Math.round(slowest));
        [since, frames, slowest] = [now, 1, 0];
      };
      let id = requestAnimationFrame(tick);
      destroyRef.onDestroy(() => cancelAnimationFrame(id));
    });
  }

  protected pick(o: (typeof this.options)[number], e: Event): void {
    this.now.set(o.label);
    this.plates.emit(o.plates);
    // 放掉焦點，不然接著按空白鍵踩踏板會變成又按一次按鈕
    (e.currentTarget as HTMLElement).blur();
  }
}
