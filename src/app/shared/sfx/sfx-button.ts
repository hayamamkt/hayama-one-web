import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Icon } from '../icon';
import { Sfx } from './sfx';

/** 音效開關：喇叭有聲波是開著，打叉是關掉 */
@Component({
  selector: 'app-sfx-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `
    @let label = i18n.t().ride.sfx;
    <button
      type="button"
      class="sfx"
      [attr.aria-pressed]="sfx.on()"
      [attr.aria-label]="label"
      [title]="label"
      (click)="sfx.toggle()"
    >
      <app-icon [name]="sfx.on() ? 'sound-on' : 'sound-off'" />
    </button>
  `,
  styles: `
    /* 跟旅行手帳、音樂一樣大的圓鈕 */
    .sfx {
      width: var(--round-button, 42px);
      height: var(--round-button, 42px);
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 999px;
      background: rgb(var(--paper-rgb) / 0.92);
      color: var(--ink);
      font-size: 20px;
      cursor: pointer;
    }
    .sfx:hover {
      background: var(--paper);
    }
  `,
})
export class SfxButton {
  protected readonly i18n = inject(I18n);
  protected readonly sfx = inject(Sfx);
}
