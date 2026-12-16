import type { Lang } from '../i18n/langs';

/** 由 scripts/build-content.mjs 產生，欄位要跟那邊一致 */
export interface NewsSummary {
  slug: string;
  lang: Lang;
  title: string;
  date: string;
  summary: string;
  cover: string | null;
  tags: NewsTag[];
  game: string | null;
  sourceUrl: string | null;
  /** original 原文；machine AI 草稿；human 人工校過；missing 尚未翻譯（內容是原文） */
  translation: 'original' | 'machine' | 'human' | 'missing';
  /** 內文實際使用的語言 */
  contentLang: Lang;
}

export interface NewsPost extends NewsSummary {
  html: string;
}

/**
 * 公布欄的分類（顯示順序就是篩選鈕的順序）
 * island：島的大小事（hayama.one 這座島本身）；sigiroll／ninmei／bff：各款遊戲的開發日誌；daily：日常
 */
export const NEWS_TAGS = ['island', 'sigiroll', 'ninmei', 'bff', 'daily'] as const;
export type NewsTag = (typeof NEWS_TAGS)[number];
