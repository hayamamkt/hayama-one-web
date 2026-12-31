/**
 * 首頁島上的建築。標籤的位置由 3D 島算；3D 沒載好時照 pages/island/island-still.ts。
 */
export type BuildingId =
  | 'breakout'
  | 'sigiroll'
  | 'ninmei'
  | 'blog'
  | 'lot'
  | 'news'
  | 'works'
  | 'shop'
  | 'rental'
  | 'boat';

export type BuildingLink =
  | { kind: 'route'; path: string[]; query?: Record<string, string> }
  | { kind: 'external'; href: string }
  | { kind: 'none' };

/** 騎車頁的網址帶這個：先去小舖，出來才換裝、選玩法 */
export const SHOP_PARAM = 'shop';

export interface Building {
  id: BuildingId;
  link: BuildingLink;
}

export const BUILDINGS: Building[] = [
  {
    id: 'breakout',
    link: { kind: 'route', path: ['games', 'breakout-fever-forever'] },
  },
  {
    id: 'sigiroll',
    link: { kind: 'route', path: ['games', 'sigiroll-chronicles'] },
  },
  { id: 'lot', link: { kind: 'none' } },
  { id: 'blog', link: { kind: 'external', href: 'https://blog.hayama.one/' } },
  {
    id: 'ninmei',
    link: { kind: 'route', path: ['games', 'not-in-the-job-description'] },
  },
  { id: 'news', link: { kind: 'route', path: ['news'] } },
  // 作品陳列館（舊作展）：高台上電玩館和希戟羅之塔中間
  { id: 'works', link: { kind: 'route', path: ['works'] } },
  // 碼頭的吊飾小舖：一到就站在櫃檯前面
  { id: 'shop', link: { kind: 'route', path: ['ride', 'home'], query: { [SHOP_PARAM]: '1' } } },
  // 小舖旁邊的出租腳踏車：騎腳踏車逛本島
  { id: 'rental', link: { kind: 'route', path: ['ride', 'home'] } },
  // 碼頭邊的小帆船
  { id: 'boat', link: { kind: 'route', path: ['ride'] } },
];
