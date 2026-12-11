import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Theme } from '../../core/theme/theme';
import { Icon } from '../icon';

/** 淺色／深色主題的切換鈕（半黑半白的圓）：跟手帳、音樂一樣大的圓鈕 */
@Component({
  selector: 'app-theme-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `
    @let label = theme.dark() ? i18n.t().nav.themeLight : i18n.t().nav.themeDark;
    <button
      type="button"
      class="theme"
      [attr.aria-pressed]="theme.dark()"
      [attr.aria-label]="label"
      [title]="label"
      (click)="theme.toggle()"
    >
      <app-icon name="contrast" />
    </button>
  `,
  styles: `
    .theme {
      width: var(--round-button, 42px);
      height: var(--round-button, 42px);
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 999px;
      background: var(--theme-button-bg, rgb(var(--paper-rgb) / 0.92));
      color: var(--ink);
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
    }
    .theme:hover {
      background: var(--paper);
    }
    /* 深色時半邊亮的那側換過來，看得出現在是哪一邊 */
    .theme[aria-pressed='true'] app-icon {
      transform: scaleX(-1);
    }
  `,
})
export class ThemeButton {
  protected readonly i18n = inject(I18n);
  protected readonly theme = inject(Theme);
}
