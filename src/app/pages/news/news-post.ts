import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NewsPost } from '../../core/content/news';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { PageShell } from '../../shared/page-shell';

@Component({
  selector: 'app-news-post',
  imports: [RouterLink, PageShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './news-post.html',
  styleUrl: './news.css',
})
export class NewsPostPage {
  /** 由 newsPostResolver 提供 */
  readonly post = input.required<NewsPost>();

  protected readonly i18n = inject(I18n);
  private readonly seo = inject(Seo);

  constructor() {
    effect(() => {
      const p = this.post();
      this.seo.set({
        path: `news/${p.slug}`,
        title: p.title,
        description: p.summary,
        image: p.cover,
        type: 'article',
      });
    });
  }
}
