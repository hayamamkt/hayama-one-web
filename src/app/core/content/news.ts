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

export const NEWS_TAGS = ['devlog', 'daily'] as const;
export type NewsTag = (typeof NEWS_TAGS)[number];
