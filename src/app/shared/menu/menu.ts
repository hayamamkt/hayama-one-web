import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/**
 * 右上角的那排按鈕：寬螢幕照舊攤開一排；窄螢幕（640px 以下）收成一顆 ☰，點開往下掉一張小選單。
 *
 * 選單只在再按一次 ☰、點外面、按 Esc 時收起來。按裡面的按鈕不會自動收：
 * 旅行手帳的 <dialog> 就在按鈕裡面，選單一收（display: none）手帳也會跟著不見。
 * 要收的（例如換裝會開一張蓋住畫面的卡），由頁面呼叫 close()。
 */
@Component({
  selector: 'app-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'outside($event)',
    '(document:keydown.escape)': 'close()',
  },
  template: `
    @let nav = i18n.t().nav;
    <button
      type="button"
      class="burger"
      aria-controls="site-menu"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="open() ? nav.close : nav.menu"
      [title]="open() ? nav.close : nav.menu"
      (click)="open.set(!open())"
    >
      {{ open() ? '✕' : '☰' }}
    </button>
    <div id="site-menu" class="items" [class.open]="open()">
      <ng-content />
    </div>
  `,
  styles: `
    /* 寬螢幕：自己不佔位置，按鈕直接排在頁面給的那一排 */
    .burger {
      display: none;
    }
    .items {
      display: contents;
    }

    @media (max-width: 640px) {
      :host {
        position: relative;
      }
      .burger {
        width: var(--round-button, 42px);
        height: var(--round-button, 42px);
        display: grid;
        place-items: center;
        border: 0;
        border-radius: 999px;
        background: rgb(var(--paper-rgb) / 0.92);
        color: var(--ink);
        font-size: 20px;
        font-weight: 900;
        cursor: pointer;
      }
      .burger[aria-expanded='true'] {
        background: var(--ink);
        color: var(--paper);
      }
      .items {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        z-index: 10;
        display: none;
        flex-direction: column;
        align-items: flex-end;
        gap: 8px;
        padding: 10px;
        border-radius: 22px;
        background: rgb(var(--paper-rgb) / 0.96);
        box-shadow: 0 6px 20px rgb(16 35 58 / 0.2);
        animation: drop 0.18s ease-out;
      }
      .items.open {
        display: flex;
      }
    }
    @keyframes drop {
      from {
        opacity: 0;
        translate: 0 -6px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .items {
        animation: none;
      }
    }
  `,
})
export class Menu {
  protected readonly i18n = inject(I18n);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);

  close(): void {
    this.open.set(false);
  }

  /** 點到選單以外的地方就收起來（手帳的 dialog 也在選單裡面，點它不算外面） */
  protected outside(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }
}
