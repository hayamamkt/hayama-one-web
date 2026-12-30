import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';

/** 搖桿頭最多推多遠（px）；推不到這麼多不算（手指放著會微微抖） */
const REACH = 44;
const DEAD = 0.15;

/**
 * 下車走路的虛擬搖桿（觸控）：左下角一塊區域，手指按哪裡搖桿就到哪裡，往哪推就往哪走，推越多走越快。
 * 畫面的其他地方留給另一隻手滑動轉視角。
 */
@Component({
  selector: 'app-walk-stick',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="base"
      role="img"
      [attr.aria-label]="i18n.t().ride.plaza.stick"
      [class.held]="!!at()"
      [style.left.px]="at()?.x"
      [style.top.px]="at()?.y"
    >
      <span class="knob" [style.translate]="knob()"></span>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      left: 0;
      bottom: 0;
      width: min(46%, 300px);
      height: min(46%, 300px);
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    .base {
      position: absolute;
      left: 84px;
      top: calc(100% - 84px - env(safe-area-inset-bottom));
      width: 120px;
      height: 120px;
      margin: -60px 0 0 -60px;
      display: grid;
      place-items: center;
      border: 3px solid rgb(var(--paper-rgb) / 0.9);
      border-radius: 50%;
      background: rgb(var(--ink-rgb) / 0.22);
      box-shadow: 0 4px 14px rgb(16 35 58 / 0.3);
      pointer-events: none;
    }
    .base.held {
      background: rgb(var(--ink-rgb) / 0.34);
    }
    .knob {
      width: 54px;
      height: 54px;
      border: 3px solid #fff;
      border-radius: 50%;
      background: var(--siroll-500);
      box-shadow: 0 3px 10px rgb(16 35 58 / 0.35);
    }
  `,
  host: {
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'drag($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'up($event)',
    '(lostpointercapture)': 'up($event)',
    '(contextmenu)': '$event.preventDefault()',
  },
})
export class WalkStick {
  protected readonly i18n = inject(I18n);
  /** 往哪走：x 往右、y 往前，長度最多 1；放開是 0 */
  readonly move = output<{ x: number; y: number }>();
  /** 搖桿的中心（這塊區域裡的位置）；沒按著是 null，待在左下角 */
  protected readonly at = signal<{ x: number; y: number } | null>(null);
  private readonly push = signal({ x: 0, y: 0 });
  protected readonly knob = computed(() => `${this.push().x * REACH}px ${this.push().y * REACH}px`);
  private pointer: number | null = null;
  private origin = { x: 0, y: 0 };

  protected down(e: PointerEvent): void {
    if (this.pointer !== null) return;
    e.preventDefault();
    const host = e.currentTarget as HTMLElement;
    host.setPointerCapture(e.pointerId);
    this.pointer = e.pointerId;
    this.origin = { x: e.clientX, y: e.clientY };
    const box = host.getBoundingClientRect();
    this.at.set({ x: e.clientX - box.left, y: e.clientY - box.top });
  }

  protected drag(e: PointerEvent): void {
    if (e.pointerId !== this.pointer) return;
    const x = (e.clientX - this.origin.x) / REACH;
    const y = (e.clientY - this.origin.y) / REACH;
    const far = Math.max(1, Math.hypot(x, y));
    this.push.set({ x: x / far, y: y / far });
    const still = Math.hypot(x, y) < DEAD;
    this.move.emit(still ? { x: 0, y: 0 } : { x: x / far, y: -y / far });
  }

  protected up(e: PointerEvent): void {
    if (e.pointerId === this.pointer) this.release();
  }

  private release(): void {
    this.pointer = null;
    this.at.set(null);
    this.push.set({ x: 0, y: 0 });
    this.move.emit({ x: 0, y: 0 });
  }
}
