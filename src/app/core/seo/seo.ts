import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { I18n } from '../i18n/i18n';
import { DEFAULT_LANG, LANGS, LANG_INFO, ORIGIN, pageUrl } from '../i18n/langs';

export interface PageSeo {
  /** 不填就只用網站名稱 */
  title?: string;
  description?: string;
  /** 語言前綴之後的路徑，例如 'news/abc'；首頁是 '' */
  path: string;
  image?: string | null;
  type?: 'website' | 'article';
}

/** 分享連結的預覽圖（1200×630）。換圖時要換新檔名，LINE 這類 App 才不會繼續拿快取的舊圖 */
const DEFAULT_IMAGE = '/og-island-2027-01.jpg';

/** 每頁的 <title>、描述、OG 卡片、canonical 與 hreflang */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly i18n = inject(I18n);

  set(page: PageSeo): void {
    const lang = this.i18n.lang();
    const t = this.i18n.t();
    const fullTitle = page.title ? `${page.title}｜${t.site.name}` : t.site.name;
    const description = page.description || t.site.description;
    const url = pageUrl(lang, page.path);
    const image = absolute(page.image || DEFAULT_IMAGE);

    this.title.setTitle(fullTitle);
    const tags: Record<string, string> = {
      description,
      'og:title': fullTitle,
      'og:description': description,
      'og:url': url,
      'og:image': image,
      'og:type': page.type ?? 'website',
      'og:site_name': t.site.name,
      'og:locale': LANG_INFO[lang].ogLocale,
      'twitter:card': 'summary_large_image',
    };
    for (const [key, content] of Object.entries(tags)) {
      const attr = key.startsWith('og:') ? 'property' : 'name';
      this.meta.updateTag({ [attr]: key, content }, `${attr}="${key}"`);
    }

    this.setLinks([
      { rel: 'canonical', href: url },
      ...LANGS.map((l) => ({
        rel: 'alternate',
        hreflang: LANG_INFO[l].htmlLang,
        href: pageUrl(l, page.path),
      })),
      { rel: 'alternate', hreflang: 'x-default', href: pageUrl(DEFAULT_LANG, page.path) },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: t.news.rssTitle,
        href: `${ORIGIN}/${lang}/index.xml`,
      },
    ]);
  }

  private setLinks(links: Record<string, string>[]): void {
    const head = this.document.head;
    head.querySelectorAll('link[data-seo]').forEach((el) => el.remove());
    for (const attrs of links) {
      const link = this.document.createElement('link');
      link.setAttribute('data-seo', '');
      for (const [k, v] of Object.entries(attrs)) link.setAttribute(k, v);
      head.appendChild(link);
    }
  }
}

const absolute = (src: string) => (/^https?:\/\//.test(src) ? src : `${ORIGIN}${src}`);
