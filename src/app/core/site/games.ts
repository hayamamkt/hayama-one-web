/** 遊戲的基本資料（不分語言的部分）。文案在 i18n 字典裡。 */
export interface GameInfo {
  slug: GameSlug;
  itchUrl: string | null;
  /** itch.io 的嵌入網址（https://itch.io/embed-upload/<id>），拿到之後填上就會直接嵌入 */
  embedUrl: string | null;
  embedRatio: string;
  status: 'released' | 'developing' | 'jam';
}

export type GameSlug =
  'breakout-fever-forever' | 'sigiroll-chronicles' | 'not-in-the-job-description';

export const GAMES: Record<GameSlug, GameInfo> = {
  'breakout-fever-forever': {
    slug: 'breakout-fever-forever',
    itchUrl: 'https://hayamamkt.itch.io/breakout-fever-forever',
    embedUrl: null,
    embedRatio: '2 / 3',
    status: 'released',
  },
  'sigiroll-chronicles': {
    slug: 'sigiroll-chronicles',
    itchUrl: null,
    embedUrl: null,
    embedRatio: '16 / 9',
    status: 'developing',
  },
  'not-in-the-job-description': {
    slug: 'not-in-the-job-description',
    itchUrl: 'https://hayamamkt.itch.io/not-in-the-job-description',
    embedUrl: null,
    embedRatio: '16 / 9',
    status: 'jam',
  },
};

export const BLOG_URL = 'https://blog.hayama.one/';
export const ITCH_URL = 'https://hayamamkt.itch.io/';
