import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { DEFAULT_LANG, LANG_INFO, Lang } from './langs';
import { DEFAULT_DICT, DICT_LOADERS, type Dict } from './dicts';

/**
 * 目前語言與對應的字典。語言由 :lang 路由的 resolver 設定（use）：
 * 字典載好了才換語言，畫面不會先閃一下別的語言；載過的留著，換回來不用再抓。
 */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly document = inject(DOCUMENT);
  private readonly dicts = signal<Partial<Record<Lang, Dict>>>({ [DEFAULT_LANG]: DEFAULT_DICT });

  readonly lang = signal<Lang>(DEFAULT_LANG);
  readonly t = computed(() => this.dicts()[this.lang()] ?? DEFAULT_DICT);

  async use(lang: Lang): Promise<void> {
    await this.load(lang);
    this.lang.set(lang);
    this.document.documentElement.lang = LANG_INFO[lang].htmlLang;
  }

  /** 先把某個語言的字典抓下來（例如滑到語言按鈕上時），真的切換時就不用等 */
  async load(lang: Lang): Promise<void> {
    if (this.dicts()[lang]) return;
    const dict = await DICT_LOADERS[lang]();
    this.dicts.update((all) => ({ ...all, [lang]: dict }));
  }

  /** 日期一律用台北時區顯示，伺服器預渲染和瀏覽器才會一致 */
  formatDate(iso: string): string {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' })
      .format(new Date(iso))
      .replaceAll('-', '.');
  }
}
