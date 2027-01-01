import { ChangeDetectionStrategy, Component, ElementRef, inject, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/**
 * 掛在龍身上的「跟著龍飛」：飛在天上的龍很小、又一直動，手機上很難點到，按這個也一樣。
 * 位置每一格都在變，場景直接叫 place() 搬它，不經過 Angular 的更新
 */
@Component({
  selector: 'app-dragon-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" (click)="follow.emit()">
    🐉 {{ i18n.t().dragon.follow }}
  </button>`,
  styles: `
    :host {
      position: absolute;
      left: 0;
      top: 0;
      z-index: 1;
      pointer-events: none;
      visibility: hidden;
      will-change: transform;
    }
    button {
      pointer-events: auto;
      min-height: 34px;
      padding: 0 12px;
      border: 2px solid var(--siroll-500);
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
      font-size: 13px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgb(16 35 58 / 0.25);
      translate: -50% 0;
      cursor: pointer;
    }
    button:hover {
      background: var(--siroll-500);
      color: #fff;
    }
    @media (pointer: coarse) {
      button {
        min-height: 40px;
      }
    }
  `,
})
export class DragonTag {
  protected readonly i18n = inject(I18n);
  readonly follow = output<void>();

  private readonly style = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.style;
  private shown = false;

  /** 搬到龍的下面；null 是收起來 */
  place(at: { x: number; y: number; r: number } | null): void {
    if (at)
      this.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y + at.r + 4).toFixed(1)}px)`;
    if (!!at === this.shown) return;
    this.shown = !!at;
    this.style.visibility = at ? 'visible' : 'hidden';
  }
}
