import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { WORK_WINGS, worksInWing, workImage, workName } from '../../core/site/works';
import { ISLAND_GROWTH } from '../../core/site/island-growth';
import { PageShell } from '../../shared/page-shell';

/** 葉山的舊作展：每個分類一間展廳，作品像畫一樣掛在牆上 */
@Component({
  selector: 'app-works',
  imports: [PageShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './works.html',
  styleUrl: './works.css',
})
export class WorksPage {
  protected readonly i18n = inject(I18n);
  protected readonly image = workImage;
  protected readonly name = workName;
  protected readonly growth = ISLAND_GROWTH;
  protected readonly growthImage = (image: string) => `/works/island-growth/${image}.jpg`;
  /** 沒有展品的展廳不列 */
  protected readonly rooms = WORK_WINGS.map((wing, i) => ({
    wing,
    number: String(i + 1).padStart(2, '0'),
    works: worksInWing(wing),
  })).filter((r) => r.works.length > 0);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const t = this.i18n.t();
      seo.set({
        path: 'works',
        title: t.works.title,
        description: t.works.description,
        image: workImage('synbe'),
      });
    });
  }
}
