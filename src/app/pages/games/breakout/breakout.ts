import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { Seo } from '../../../core/seo/seo';
import { GAMES } from '../../../core/site/games';
import { PageShell } from '../../../shared/page-shell';
import { PlayBox } from '../../../shared/play-box';

@Component({
  selector: 'app-breakout',
  imports: [PageShell, PlayBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './breakout.html',
  styleUrl: './breakout.css',
})
export class BreakoutPage {
  protected readonly i18n = inject(I18n);
  protected readonly game = GAMES['breakout-fever-forever'];
  protected readonly feverColors = [
    'var(--neon-ice)',
    '#ffc24d',
    'var(--neon-orange)',
    'var(--neon-hot)',
  ];
  protected readonly elementColors = ['var(--neon-orange)', 'var(--neon-ice)', '#ffe45e'];

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const t = this.i18n.t();
      seo.set({
        path: `games/${this.game.slug}`,
        title: 'Breakout Fever Forever',
        description: t.breakout.intro,
      });
    });
  }
}
