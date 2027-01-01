import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CharmPic } from './charm-pic';
import { CharmSpin } from './charm-spin';

/** 拿起來多久（毫秒） */
const LIFT = 280;

interface Held {
  id: string;
  name: string;
}

/** 把一個吊飾拿起來看：放大、拖曳轉著看，按「放回去」、點旁邊或 Esc 就放回去 */
@Component({
  selector: 'app-charm-holder',
  imports: [CharmPic, CharmSpin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = i18n.t().ride.charms;
    <dialog
      #dialog
      [attr.aria-label]="held()?.name"
      (click)="$event.target === dialog && dialog.close()"
      (keydown.escape)="$event.stopPropagation()"
      (close)="held.set(null)"
    >
      @if (held(); as h) {
        <div class="stage" #stage>
          <!-- 模型還在路上的時候先看平面圖 -->
          <app-charm-pic [charm]="h.id" [class.gone]="solid()" />
          @defer (on immediate) {
            <app-charm-spin
              [charm]="h.id"
              [label]="h.name"
              [class.on]="solid()"
              (ready)="solid.set(true)"
            />
          }
        </div>
        <h3>{{ h.name }}</h3>
        <p>{{ c.spin }}</p>
        <button type="button" (click)="dialog.close()">{{ c.putBack }}</button>
      }
    </dialog>
  `,
  styles: `
    dialog {
      box-sizing: border-box;
      width: min(400px, calc(100% - 24px));
      max-height: calc(100% - 24px);
      padding: 16px 20px 20px;
      border: 0;
      border-radius: 22px;
      overflow: hidden auto;
      background: var(--paper);
      color: var(--ink);
      text-align: center;
      box-shadow: 0 20px 60px rgb(0 0 0 / 0.3);
    }
    dialog::backdrop {
      background: rgb(16 24 34 / 0.55); /* 遮罩深淺色都是暗的 */
    }
    /* 跟分頁裡的格子一樣的相簿紙，深淺色都一樣 */
    .stage {
      position: relative;
      width: min(100%, 52vh);
      aspect-ratio: 1;
      margin: 0 auto;
      border-radius: 16px;
      background: #f3ead8;
    }
    .stage > * {
      position: absolute;
      inset: 0;
      transition: opacity 0.15s;
    }
    app-charm-pic {
      margin: 14%;
    }
    app-charm-pic.gone,
    app-charm-spin:not(.on) {
      opacity: 0;
    }
    h3 {
      margin: 12px 0 0;
      font-size: 20px;
      font-weight: 900;
    }
    p {
      margin: 2px 0 14px;
      color: rgb(var(--ink-rgb) / 0.7);
      font-size: 14px;
    }
    button {
      min-height: 44px;
      padding: 0 24px;
      border: 0;
      border-radius: 999px;
      background: var(--siroll-500);
      color: #fff;
      font: inherit;
      font-weight: 800;
      cursor: pointer;
    }
  `,
})
export class CharmHolder {
  protected readonly i18n = inject(I18n);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly held = signal<Held | null>(null);
  /** 立體的那個畫好了 */
  protected readonly solid = signal(false);

  /** from 是分頁上的那一格：從那裡拿起來 */
  hold(charm: Held, from: Element): void {
    this.solid.set(false);
    this.held.set(charm);
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = from.getBoundingClientRect();
    const x = a.x + a.width / 2 - innerWidth / 2;
    const y = a.y + a.height / 2 - innerHeight / 2;
    dialog.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(0.3)`, opacity: 0.3 }, { transform: 'none' }],
      { duration: LIFT, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)' },
    );
  }
}
