/**
 * 首頁島上的建築。標籤的位置由 3D 島算；3D 沒載好時照 pages/island/island-still.ts。
 */
export type BuildingId =
  'breakout' | 'sigiroll' | 'ninmei' | 'blog' | 'lot' | 'news' | 'works' | 'bike' | 'boat';

export type BuildingLink =
  { kind: 'route'; path: string[] } | { kind: 'external'; href: string } | { kind: 'none' };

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
  // 葉山的部屋門口那台腳踏車：騎腳踏車逛本島
  { id: 'bike', link: { kind: 'route', path: ['ride', 'home'] } },
  // 碼頭邊的小帆船
  { id: 'boat', link: { kind: 'route', path: ['ride'] } },
];
