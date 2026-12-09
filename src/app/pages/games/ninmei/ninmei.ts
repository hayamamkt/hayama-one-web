import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { Seo } from '../../../core/seo/seo';
import { GAMES } from '../../../core/site/games';
import { PageShell } from '../../../shared/page-shell';
import { PlayBox } from '../../../shared/play-box';

@Component({
  selector: 'app-ninmei',
  imports: [PageShell, PlayBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ninmei.html',
  styleUrl: './ninmei.css',
})
export class NinmeiPage {
  protected readonly i18n = inject(I18n);
  protected readonly game = GAMES['not-in-the-job-description'];

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const n = this.i18n.t().ninmei;
      seo.set({
        path: `games/${this.game.slug}`,
        title: n.title,
        description: `${n.tagline}${n.loopIntro}`,
      });
    });
  }
}
