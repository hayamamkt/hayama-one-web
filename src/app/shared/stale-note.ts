import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { I18n } from '../core/i18n/i18n';

/**
 * 「島剛換新版」的提示：頁面開著的時候網站換了新版，點了才下載的程式就抓不到了（舊檔案已經不在），
 * 重新整理就好。放在 @defer 的 @error 裡，不要讓按鈕按了沒反應。
 */
@Component({
  selector: 'app-stale-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = i18n.t().site.stale;
    <p>{{ t.text }}</p>
    <div>
      <button type="button" class="main" (click)="reload()">{{ t.reload }}</button>
      <button type="button" (click)="closed.emit()">{{ t.later }}</button>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 60;
      top: 50%;
      left: 50%;
      translate: -50% -50%;
      box-sizing: border-box;
      width: min(340px, calc(100vw - 40px));
      padding: 20px;
      border: 1px solid rgb(var(--ink-rgb) / 0.16);
      border-radius: 18px;
      background: var(--paper);
      color: var(--ink);
      box-shadow: 0 12px 40px rgb(0 0 0 / 0.3);
      font-size: 15px;
      line-height: 1.7;
    }
    p {
      margin: 0 0 14px;
    }
    div {
      display: flex;
      gap: 8px;
    }
    button {
      padding: 9px 18px;
      border: 1px solid rgb(var(--ink-rgb) / 0.3);
      border-radius: 999px;
      background: none;
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .main {
      border-color: transparent;
      background: var(--ink);
      color: var(--paper);
    }
  `,
  host: { role: 'alertdialog' },
})
export class StaleNote {
  protected readonly i18n = inject(I18n);
  readonly closed = output<void>();

  protected reload(): void {
    location.reload();
  }
}
