import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { ISLAND_GROWTH, growthImage } from '../../core/site/island-growth';
import { WORKS, workImage } from '../../core/site/works';
import { PageShell } from '../../shared/page-shell';

/** 作品陳列館的大廳：兩扇門，一邊是小島的成長，一邊是葉山的舊作 */
@Component({
  selector: 'app-museum',
  imports: [PageShell, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './museum.html',
  styleUrl: './museum.css',
})
export class MuseumPage {
  protected readonly i18n = inject(I18n);
  protected readonly growthCount = ISLAND_GROWTH.length;
  protected readonly growthCover = growthImage(ISLAND_GROWTH[ISLAND_GROWTH.length - 1].image);
  protected readonly earlyCount = WORKS.length;
  protected readonly earlyCover = workImage('synbe');

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const t = this.i18n.t();
      seo.set({
        path: 'works',
        title: t.museum.title,
        description: t.museum.description,
        image: this.growthCover,
      });
    });
  }
}
