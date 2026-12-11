import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import type { Rhythm } from '../three/ride-scene';

/** 挑戰的節奏表：下一腳該踩的那隻亮起來，中間是連擊數；踩錯腳就紅一下 */
@Component({
  selector: 'app-ride-rhythm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.slip]': 'rhythm().slip', 'aria-live': 'off' },
  template: `
    @let t = i18n.t().ride.rhythm;
    @let rh = rhythm();
    <span class="foot" [class.next]="rh.next !== 'R'">{{ t.left }}</span>
    <span class="combo">{{ rh.slip ? t.slip : t.combo + ' ×' + rh.combo }}</span>
    <span class="foot" [class.next]="rh.next !== 'L'">{{ t.right }}</span>
  `,
  styles: `
    :host {
      position: absolute;
      left: 50%;
      bottom: max(28px, env(safe-area-inset-bottom));
      translate: -50% 0;
      display: flex;
      align-items: center;
      gap: 10px;
      pointer-events: none;
    }
    .foot {
      min-width: 58px;
      padding: 8px 12px;
      border-radius: 12px;
      background: rgb(var(--paper-rgb) / 0.6);
      color: var(--ink);
      font-weight: 900;
      text-align: center;
      opacity: 0.55;
      transition:
        opacity 0.1s,
        transform 0.1s;
    }
    .foot.next {
      background: var(--siroll-500);
      color: #fff;
      opacity: 1;
      transform: scale(1.08);
    }
    .combo {
      min-width: 96px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
      font-weight: 800;
      text-align: center;
    }
    :host(.slip) .combo {
      background: #e2574c;
      color: #fff;
    }
    /* 觸控：下面有三顆大鈕，上面還有一行提示（ride.css 的 .hint，bottom 132px），排在提示上面；提示在窄手機可能折成兩行，所以多留一行的高度 */
    @media (pointer: coarse) {
      :host {
        bottom: 196px;
      }
    }
  `,
})
export class RideRhythm {
  protected readonly i18n = inject(I18n);
  readonly rhythm = input.required<Rhythm>();
}
