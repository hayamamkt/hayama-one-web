import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { RIDE_MODES, type RideMode } from '../../../core/site/ride';

/**
 * 一上岸先選玩法：逛島還是挑戰，兩張大卡片。
 * 外框（位置、底色、彈出來的動畫）跟其他面板一樣，用 ride.css 的 `.docked`。
 */
@Component({
  selector: 'app-ride-modes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let m = i18n.t().ride.modes;
    <h2>{{ m.title }}</h2>
    <div class="cards">
      @for (mode of modes; track mode) {
        <button type="button" class="card" (click)="chosen.emit(mode)">
          <b>{{ m[mode].name }}</b>
          <span>{{ m[mode].desc }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      width: min(560px, calc(100% - 32px));
    }
    h2 {
      margin: 0 0 6px;
      font-size: 22px;
      font-weight: 900;
    }
    .cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 12px;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 16px;
      border: 3px solid transparent;
      border-radius: 16px;
      background: var(--siroll-100);
      color: var(--ink);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition:
        transform 0.15s,
        border-color 0.15s;
    }
    .card b {
      font-size: 19px;
      font-weight: 900;
    }
    .card span {
      font-size: 13.5px;
      line-height: 1.55;
    }
    .card:hover,
    .card:focus-visible {
      border-color: var(--siroll-500);
      transform: translateY(-2px);
    }
    @media (max-width: 520px) {
      .cards {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class RideModes {
  protected readonly i18n = inject(I18n);
  protected readonly modes = RIDE_MODES;
  readonly chosen = output<RideMode>();
}
