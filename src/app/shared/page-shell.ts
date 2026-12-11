import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18n } from '../core/i18n/i18n';
import { BLOG_URL, ITCH_URL } from '../core/site/games';
import { MUSIC_CREDITS } from '../core/site/music';
import { LangSwitch } from './lang-switch';
import { ThemeButton } from './theme/theme-button';

export type ShellTheme = 'paper' | 'neon' | 'pixel';

/** 首頁以外的頁面外框：頂部列、主內容、頁尾。每款遊戲可以換主題。 */
@Component({
  selector: 'app-page-shell',
  imports: [ThemeButton, RouterLink, RouterLinkActive, LangSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"theme-" + theme()' },
  templateUrl: './page-shell.html',
  styleUrl: './page-shell.css',
})
export class PageShell {
  readonly theme = input<ShellTheme>('paper');
  protected readonly i18n = inject(I18n);
  protected readonly blogUrl = BLOG_URL;
  protected readonly itchUrl = ITCH_URL;
  protected readonly credits = MUSIC_CREDITS;
}
