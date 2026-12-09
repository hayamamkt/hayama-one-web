import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { DEFAULT_LANG, LANG_INFO, Lang } from './langs';
import { DICTS } from './dicts';

/** 目前語言與對應的字典。語言由 :lang 路由的 resolver 設定。 */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);

  readonly lang = signal<Lang>(DEFAULT_LANG);
  readonly t = computed(() => DICTS[this.lang()]);

  use(lang: Lang): void {
    this.lang.set(lang);
    this.document.documentElement.lang = LANG_INFO[lang].htmlLang;
  }

  /** 日期一律用台北時區顯示，伺服器預渲染和瀏覽器才會一致 */
  formatDate(iso: string): string {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' })
      .format(new Date(iso))
      .replaceAll('-', '.');
  }
}
