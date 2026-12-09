import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NEWS_TAGS, NewsSummary, NewsTag } from '../../core/content/news';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { PageShell } from '../../shared/page-shell';

type Filter = 'all' | NewsTag;

@Component({
  selector: 'app-news-list',
  imports: [RouterLink, PageShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './news-list.html',
  styleUrl: './news.css',
})
export class NewsListPage {
  /** 由 newsIndexResolver 提供 */
  readonly news = input.required<NewsSummary[]>();

  protected readonly i18n = inject(I18n);
  protected readonly filters: Filter[] = ['all', ...NEWS_TAGS];
  protected readonly filter = signal<Filter>('all');

  protected readonly visible = computed(() => {
    const f = this.filter();
    return f === 'all' ? this.news() : this.news().filter((n) => n.tags.includes(f));
  });

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const t = this.i18n.t();
      seo.set({ path: 'news', title: t.news.title, description: t.news.description });
    });
  }
}
