import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import type { Building } from '../../core/site/island';
import { SEA_OPEN } from '../../core/site/ride';

/**
 * 建築的入口按鈕：左下卡片和 3D 標籤底下共用同一顆。
 * 站內頁面用 routerLink，外部網站另開新視窗；沒有連結的（施工中）什麼都不畫。
 * variant 是 pin-go 時，按鈕釘在 --x、--y 這一點（由外面設定），浮在建築標籤底下。
 * 小帆船的「出海」不直接換頁：送出 sail，首頁先讓 3D 的船開走再換（按住 Ctrl、中鍵開新分頁照常）。
 * 小帆船晚上不出海（灰掉），腳踏車白天晚上都能騎；本島還沒逛完（逛島、挑戰各一次）小帆船不出海，
 * 按鈕改成「請先逛完本島」，按了送出 need，首頁就改選碼頭的出租腳踏車。
 * 小帆船還沒營業（一座離島都沒開）時，白天晚上都只寫「即將營業」，不能按。
 */
@Component({
  selector: 'app-island-enter',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  styles: `
    /* 卡片裡的入口按鈕 */
    .enter {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 18px;
      border-radius: 999px;
      background: var(--siroll-500);
      color: #fff;
      font-weight: 800;
      text-decoration: none;
    }
    .enter:hover {
      background: var(--siroll-600);
    }
    /* 小帆船晚上不出海：灰灰的、按不了 */
    .enter.off {
      background: #5b6275;
      cursor: default;
    }
    /* 小帆船還不能出海：按了帶你去騎腳踏車 */
    .enter.lock {
      border: 0;
      background: #3a3f4a;
      font: inherit;
      font-weight: 800;
      cursor: pointer;
    }
    /* 建築名稱底下的入口按鈕：釘在標籤箭頭指的那一點（--x、--y），往下留一點空隙 */
    .enter.pin-go {
      position: absolute;
      left: var(--x);
      top: var(--y);
      translate: -50% 12px;
      margin: 0;
      min-height: 40px;
      padding: 0 16px;
      border: 2px solid #fff;
      font-size: clamp(13px, 1vw, 15px);
      white-space: nowrap;
      box-shadow: 0 6px 18px rgb(59 29 140 / 0.45);
      pointer-events: auto;
      animation: pin-go-in 0.25s ease-out;
    }
    @keyframes pin-go-in {
      from {
        opacity: 0;
        transform: translateY(-6px) scale(0.9);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .enter.pin-go {
        animation: none;
      }
    }
  `,
  template: `
    @let b = building();
    @let t = i18n.t();
    @if (b.id === 'boat' && !seaOpen) {
      <span [class]="cls() + ' off'">{{ t.island.gate.soon }}</span>
    } @else if (b.id === 'boat' && night()) {
      <span [class]="cls() + ' off'">{{ t.island.gate.night }}</span>
    } @else if (b.id === 'boat' && !sailable()) {
      <button type="button" [class]="cls() + ' lock'" (click)="need.emit()">
        {{ t.island.gate.locked }}
      </button>
    } @else {
      @switch (b.link.kind) {
        @case ('route') {
          @if (b.id === 'boat') {
            <!-- 一般的連結（開新分頁照常），點下去由首頁先讓船開走再換頁 -->
            <a
              [class]="cls()"
              [href]="'/' + i18n.lang() + '/' + b.link.path.join('/')"
              (click)="onSail($event)"
              >{{ cta() }} →</a
            >
          } @else {
            <a
              [class]="cls()"
              [routerLink]="['/', i18n.lang(), ...b.link.path]"
              [queryParams]="b.link.query"
              >{{ cta() }} →</a
            >
          }
        }
        @case ('external') {
          <a [class]="cls()" [href]="b.link.href" target="_blank" rel="noopener"
            >{{ cta() }} ↗<span class="sr-only">{{ t.nav.external }}</span></a
          >
        }
      }
    }
  `,
})
export class IslandEnter {
  protected readonly i18n = inject(I18n);
  readonly building = input.required<Building>();
  /** 額外的 class，例如標籤底下那顆用 pin-go */
  readonly variant = input('');
  /** 晚上：小帆船不出海（腳踏車照騎） */
  readonly night = input(false);
  /** 本島逛完了，小帆船可以出海 */
  readonly sailable = input(true);
  /** 點了小帆船的「出海」 */
  readonly sail = output<void>();
  /** 小帆船還不能出海，按了「請先逛完本島」 */
  readonly need = output<void>();

  protected readonly seaOpen = SEA_OPEN;
  protected readonly cls = computed(() => `enter ${this.variant()}`.trim());
  protected readonly cta = computed(() => this.i18n.t().island.buildings[this.building().id].cta);

  protected onSail(e: MouseEvent): void {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    this.sail.emit();
  }
}
