import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { I18n } from '../core/i18n/i18n';
import { LANGS, LANG_INFO } from '../core/i18n/langs';

/** 中／EN／日 切換：保留目前頁面，只換語言前綴。滑過去、Tab 到就先抓那個語言的字典，按下去不用等 */
@Component({
  selector: 'app-lang-switch',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="langs" [attr.aria-label]="i18n.t().nav.language">
      @for (l of langs; track l.code) {
        <a
          [routerLink]="['/', l.code, ...rest()]"
          [attr.hreflang]="l.htmlLang"
          [attr.lang]="l.htmlLang"
          [attr.aria-current]="l.code === i18n.lang() ? 'true' : null"
          [title]="l.name"
          (pointerenter)="i18n.load(l.code)"
          (focus)="i18n.load(l.code)"
          >{{ l.short }}</a
        >
      }
    </nav>
  `,
  styles: `
    .langs {
      display: flex;
      gap: 2px;
      padding: 3px;
      border-radius: 999px;
      background: var(--lang-bg, rgb(var(--paper-rgb) / 0.92));
    }
    a {
      min-width: 40px;
      min-height: 36px;
      display: grid;
      place-items: center;
      padding: 0 10px;
      border-radius: 999px;
      font-weight: 700;
      font-size: 14px;
      text-decoration: none;
      color: var(--lang-fg, var(--ink));
    }
    a[aria-current] {
      background: var(--lang-active-bg, var(--ink));
      color: var(--lang-active-fg, var(--paper));
    }
    a:not([aria-current]):hover {
      background: rgb(var(--ink-rgb) / 0.08);
    }
  `,
})
export class LangSwitch {
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);

  protected readonly langs = LANGS.map((code) => ({ code, ...LANG_INFO[code] }));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** 語言之後的路徑段，例如 ['news', 'abc'] */
  protected readonly rest = computed(() =>
    this.url().split(/[?#]/)[0].split('/').filter(Boolean).slice(1),
  );
}
