import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/**
 * 跟著龍飛的時候，畫面下面那一排：「我要下車」一直都在（電腦也可以按 Esc），騎車頁多一個 📷。
 * 一出現就把焦點放在「我要下車」，用鍵盤的人不用找
 */
@Component({
  selector: 'app-dragon-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let d = i18n.t().dragon;
    <p class="sr-only" role="status">{{ d.flying }}</p>
    @if (camera()) {
      <button type="button" (click)="photo.emit()">
        📷 {{ i18n.t().ride.photo.open }} <kbd class="key">C</kbd>
      </button>
    }
    <button #off type="button" class="off" (click)="leave.emit()">
      🪂 {{ d.leave }} <kbd class="key">Esc</kbd>
    </button>
  `,
  styles: `
    :host {
      position: absolute;
      left: 50%;
      bottom: max(28px, env(safe-area-inset-bottom));
      translate: -50% 0;
      z-index: 3;
      display: flex;
      gap: 12px;
    }
    button {
      min-height: 46px;
      padding: 0 20px;
      border: 0;
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
      font-size: 15px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 6px 18px rgb(16 35 58 / 0.25);
      cursor: pointer;
    }
    .off {
      background: var(--siroll-500);
      color: #fff;
    }
    .off:hover {
      background: var(--siroll-600);
    }
  `,
})
export class DragonBar {
  protected readonly i18n = inject(I18n);
  /** 可以拍照（騎車頁） */
  readonly camera = input(false);
  readonly photo = output<void>();
  readonly leave = output<void>();
  private readonly off = viewChild.required<ElementRef<HTMLButtonElement>>('off');

  constructor() {
    afterNextRender(() => this.off().nativeElement.focus({ preventScroll: true }));
  }
}
