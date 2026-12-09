import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { I18n } from '../core/i18n/i18n';
import { GameInfo } from '../core/site/games';

/**
 * 遊戲試玩框。有 embedUrl 時按下按鈕才載入 itch.io 的 iframe（避免一進頁面就載整個遊戲）；
 * 還沒有的話就顯示前往 itch.io 的連結。
 */
@Component({
  selector: 'app-play-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = i18n.t();
    <div class="box" [style.aspect-ratio]="game().embedRatio">
      @if (playing() && embed(); as src) {
        <iframe [src]="src" [title]="title()" allowfullscreen></iframe>
      } @else {
        <div class="cover">
          <ng-content />
          @if (embed()) {
            <button type="button" class="play" (click)="playing.set(true)">
              ▶ {{ t.game.playHere }}
            </button>
          } @else {
            <p class="soon">{{ t.game.embedSoon }}</p>
          }
          @if (game().itchUrl; as url) {
            <a class="itch" [href]="url" target="_blank" rel="noopener"
              >{{ t.game.openItch }} ↗<span class="sr-only">{{ t.nav.external }}</span></a
            >
          }
          @if (keyboardOnly()) {
            <p class="keys">⌨ {{ t.game.keyboardOnly }}</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .box {
      position: relative;
      width: 100%;
      max-height: 80dvh;
      border-radius: var(--box-radius, 16px);
      overflow: hidden;
      background: var(--box-bg, #120e24);
      color: #f5eefe;
    }
    iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .cover {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 24px;
      text-align: center;
    }
    .play {
      min-height: 48px;
      padding: 0 28px;
      border: 0;
      border-radius: 999px;
      background: var(--box-accent, #ff5fa2);
      color: #120e24;
      font-weight: 900;
      font-size: 18px;
    }
    .soon,
    .keys {
      margin: 0;
      font-size: 14px;
      opacity: 0.8;
    }
    .itch {
      color: inherit;
      font-weight: 700;
    }
  `,
})
export class PlayBox {
  readonly game = input.required<GameInfo>();
  readonly title = input.required<string>();
  readonly keyboardOnly = input(false);

  protected readonly i18n = inject(I18n);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly playing = signal(false);

  /** 只信任寫在 games.ts 裡的 itch.io 網址 */
  protected readonly embed = computed(() => {
    const url = this.game().embedUrl;
    return url?.startsWith('https://itch.io/embed-upload/')
      ? this.sanitizer.bypassSecurityTrustResourceUrl(url)
      : null;
  });
}
