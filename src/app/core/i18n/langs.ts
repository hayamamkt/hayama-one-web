/** 網站支援的語言。路由前綴就是這裡的值，例如 /zh-tw/news/ */
export const LANGS = ['zh-tw', 'en', 'ja'] as const;
export type Lang = (typeof LANGS)[number];

export const DEFAULT_LANG: Lang = 'zh-tw';
export const ORIGIN = 'https://hayama.one';

export const LANG_INFO: Record<
  Lang,
  { htmlLang: string; short: string; name: string; ogLocale: string }
> = {
  'zh-tw': { htmlLang: 'zh-Hant-TW', short: '中', name: '繁體中文', ogLocale: 'zh_TW' },
  en: { htmlLang: 'en', short: 'EN', name: 'English', ogLocale: 'en_US' },
  ja: { htmlLang: 'ja', short: '日', name: '日本語', ogLocale: 'ja_JP' },
};

export const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

/** 某語言某頁的完整網址（一律帶結尾斜線，跟 Firebase 的 trailingSlash 設定一致） */
export const pageUrl = (lang: Lang, path: string) => `${ORIGIN}/${lang}/${path ? `${path}/` : ''}`;
