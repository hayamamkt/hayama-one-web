import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18n } from '../core/i18n/i18n';

/** 作品陳列館的切換列：大廳、小島的成長、葉山的舊作（兩個展館頁最上面都放） */
@Component({
  selector: 'app-museum-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = i18n.t();
    @let lang = i18n.lang();
    <nav [attr.aria-label]="t.museum.nav">
      <a
        [routerLink]="['/', lang, 'works']"
        [routerLinkActiveOptions]="{ exact: true }"
        routerLinkActive="on"
        >{{ t.museum.title }}</a
      >
      <span aria-hidden="true">›</span>
      <a [routerLink]="['/', lang, 'works', 'island-growth']" routerLinkActive="on">{{
        t.museum.wings.growth.name
      }}</a>
      <a [routerLink]="['/', lang, 'works', 'early']" routerLinkActive="on">{{
        t.museum.wings.early.name
      }}</a>
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin: 0 auto 28px;
    }
    a {
      display: inline-flex;
      align-items: center;
      min-height: 38px;
      padding: 0 16px;
      border: 1.5px solid rgb(var(--ink-rgb) / 0.35);
      border-radius: 999px;
      color: var(--ink);
      text-decoration: none;
      font-weight: 700;
      font-size: 14px;
    }
    a:hover,
    a.on {
      background: var(--ink);
      color: var(--paper);
      border-color: var(--ink);
    }
    span {
      opacity: 0.5;
    }
  `,
})
export class MuseumTabs {
  protected readonly i18n = inject(I18n);
}
