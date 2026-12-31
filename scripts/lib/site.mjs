// 內容腳本共用的網站設定：語言、網址、路徑。
// 前端那份在 src/app/core/i18n/langs.ts，兩邊要保持一致。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RIDE_ISLANDS, isOpenIsland } from '../../src/app/core/site/ride.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONTENT_DIR = join(ROOT, 'content');
export const NEWS_DIR = join(CONTENT_DIR, 'news');
export const GENERATED_DIR = join(ROOT, '.generated');
export const GENERATED_PUBLIC = join(GENERATED_DIR, 'public');

export const ORIGIN = 'https://hayama.one';
export const SOURCE_LANG = 'zh-tw';
export const LANGS = ['zh-tw', 'en', 'ja'];

/** 每個語言的 RSS 標題與 HTML lang 屬性 */
export const LANG_META = {
  'zh-tw': {
    htmlLang: 'zh-Hant-TW',
    siteName: '葉山的遊戲島',
    feedTitle: '葉山的遊戲島｜最新消息',
  },
  en: { htmlLang: 'en', siteName: 'Hayama Game Island', feedTitle: 'Hayama Game Island — News' },
  ja: { htmlLang: 'ja', siteName: '葉山のゲーム島', feedTitle: '葉山のゲーム島｜お知らせ' },
};

/** 不是新聞的固定頁面（相對於語言前綴） */
export const STATIC_PAGES = [
  '',
  'games/breakout-fever-forever',
  'games/sigiroll-chronicles',
  'games/not-in-the-job-description',
  'works',
  'works/early',
  'works/island-growth',
  'news',
  'privacy',
  'delete-data',
  // 能騎車的島：本島和已經開放的離島（ride/ 本身是抽島的跳板，不放）
  ...RIDE_ISLANDS.filter(isOpenIsland).map((island) => `ride/${island}`),
];

export const pageUrl = (lang, path) => `${ORIGIN}/${lang}/${path ? `${path}/` : ''}`;
