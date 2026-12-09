import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { PageShell } from '../../shared/page-shell';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, PageShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = i18n.t();
    <app-page-shell>
      <section class="lost">
        <p class="code">404</p>
        <h1>{{ t.notFound.title }}</h1>
        <p>{{ t.notFound.text }}</p>
        <a [routerLink]="['/', i18n.lang()]">{{ t.notFound.back }} →</a>
      </section>
    </app-page-shell>
  `,
  styles: `
    .lost {
      max-width: 560px;
      margin: 0 auto;
      padding: 12vh 24px;
      text-align: center;
    }
    .code {
      margin: 0;
      font-family: var(--font-latin);
      font-size: 72px;
      font-weight: 700;
      color: var(--siroll-500);
    }
    h1 {
      margin: 0 0 8px;
    }
    a {
      font-weight: 800;
    }
  `,
})
export class NotFoundPage {
  protected readonly i18n = inject(I18n);

  constructor() {
    const seo = inject(Seo);
    effect(() => seo.set({ path: '404', title: this.i18n.t().notFound.title }));
  }
}
