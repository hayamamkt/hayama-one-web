import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Music } from './music';

/** 音樂鈕：沒在播是 ♪，播放中是會跳的等化器 */
@Component({
  selector: 'app-music-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `
    @let label = i18n.t().island.music;
    <button
      type="button"
      class="music"
      [class.playing]="music.on()"
      [attr.aria-pressed]="music.on()"
      [attr.aria-label]="label"
      [title]="label"
      (click)="music.toggle()"
    >
      <span class="note" aria-hidden="true">♪</span>
      <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
    </button>
  `,
  styleUrl: './music-button.css',
})
export class MusicButton {
  protected readonly i18n = inject(I18n);
  protected readonly music = inject(Music);
}
