import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { MUSIC_CREDITS } from '../../core/site/music';
import { Music } from './music';

/** 正在播的歌與「Made with …」標註（免費方案的授權要求）；沒在播就什麼都不畫 */
@Component({
  selector: 'app-now-playing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let song = music.track();
    @if (music.on() && song) {
      <p>
        <span
          >♪ {{ song.title }} ·
          <a [href]="credits[song.madeWith]" target="_blank" rel="noopener"
            >Made with {{ song.madeWith
            }}<span class="sr-only">{{ i18n.t().nav.external }}</span></a
          ></span
        >
      </p>
    }
  `,
  styles: `
    p {
      margin: 0;
    }
    p > span {
      padding: 5px 12px;
      border-radius: 999px;
      background: rgb(27 39 51 / 0.72);
      /* 膠囊底色固定是深的，字也固定用淺色（深色主題的 --paper 是深色，會看不見） */
      color: var(--paper-fixed);
      font-family: var(--font-latin);
      font-size: 12px;
    }
    a {
      color: inherit;
    }
  `,
})
export class NowPlaying {
  protected readonly i18n = inject(I18n);
  protected readonly music = inject(Music);
  protected readonly credits = MUSIC_CREDITS;
}
