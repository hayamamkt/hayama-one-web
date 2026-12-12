import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import type { RideMode } from '../../../core/site/ride';

/**
 * 出發前的教學說明：怎麼騎、怎麼拍照、照片書在哪，照玩法和裝置（鍵盤或觸控）挑要講的。
 * 所有說明都集中在這裡，出發之後畫面上就不再跳說明。
 * 外框（位置、底色、彈出來的動畫）跟其他面板一樣，用 ride.css 的 `.docked`。
 */
@Component({
  selector: 'app-ride-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let g = i18n.t().ride.guide;
    @let t = touch();
    <h2>{{ g.title }}</h2>
    <section>
      <h3>🚲 {{ g.ride }}</h3>
      <ul>
        @for (
          line of mode() === 'challenge'
            ? t
              ? g.challengeTouch
              : g.challengeKeys
            : t
              ? g.tourTouch
              : g.tourKeys;
          track $index
        ) {
          <li>{{ line }}</li>
        }
      </ul>
    </section>
    @if (mode() === 'tour') {
      <section>
        <h3>📷 {{ g.photo }}</h3>
        <ul>
          @for (line of t ? g.photoTouch : g.photoKeys; track $index) {
            <li>{{ line }}</li>
          }
        </ul>
      </section>
      <section>
        <h3>📔 {{ g.book }}</h3>
        <ul>
          <li>{{ t ? g.bookTouch : g.bookKeys }}</li>
        </ul>
      </section>
    }
    <button type="button" class="go" (click)="go.emit()">
      {{ g.go }} 🚲 <kbd class="key">Enter</kbd>
    </button>
  `,
  styles: `
    :host {
      width: min(520px, calc(100% - 32px));
      max-height: calc(100% - 32px);
      overflow-y: auto;
    }
    h2 {
      margin: 0 0 4px;
      font-size: 22px;
      font-weight: 900;
    }
    h3 {
      margin: 12px 0 4px;
      font-size: 15px;
      font-weight: 900;
    }
    section {
      text-align: left;
    }
    ul {
      margin: 0;
      padding-left: 1.2em;
      font-size: 14px;
      line-height: 1.6;
    }
    .go {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 44px;
      margin-top: 16px;
      padding: 0 22px;
      border: 0;
      border-radius: 999px;
      background: var(--siroll-500);
      color: #fff;
      font: inherit;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
    }
    .go:hover {
      background: var(--siroll-600);
    }
  `,
})
export class RideGuide {
  protected readonly i18n = inject(I18n);
  readonly mode = input.required<RideMode>();
  readonly touch = input(false);
  readonly go = output<void>();
}
