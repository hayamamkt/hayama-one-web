/**
 * 首頁島上的建築：位置是相對於 1440×720 插畫的百分比
 * （座標來自 tools/art/hub.py 印出的 spots）。
 */
export type BuildingId =
  'breakout' | 'sigiroll' | 'ninmei' | 'blog' | 'lot' | 'news' | 'works' | 'bike' | 'boat';

export type BuildingLink =
  { kind: 'route'; path: string[] } | { kind: 'external'; href: string } | { kind: 'none' };

export interface Building {
  id: BuildingId;
  x: number;
  y: number;
  link: BuildingLink;
}

const at = (px: number, py: number) => ({ x: +(px / 14.4).toFixed(2), y: +(py / 7.2).toFixed(2) });

export const BUILDINGS: Building[] = [
  {
    id: 'breakout',
    ...at(710, 168),
    link: { kind: 'route', path: ['games', 'breakout-fever-forever'] },
  },
  {
    id: 'sigiroll',
    ...at(956, 182),
    link: { kind: 'route', path: ['games', 'sigiroll-chronicles'] },
  },
  { id: 'lot', ...at(883, 240), link: { kind: 'none' } },
  { id: 'blog', ...at(529, 298), link: { kind: 'external', href: 'https://blog.hayama.one/' } },
  {
    id: 'ninmei',
    ...at(786, 398),
    link: { kind: 'route', path: ['games', 'not-in-the-job-description'] },
  },
  { id: 'news', ...at(620, 424), link: { kind: 'route', path: ['news'] } },
  // 作品陳列館（舊作展）：高台上電玩館和希戟羅之塔中間
  { id: 'works', ...at(857, 169), link: { kind: 'route', path: ['works'] } },
  // 葉山的部屋門口那台腳踏車：騎腳踏車逛本島
  { id: 'bike', ...at(478, 318), link: { kind: 'route', path: ['ride', 'home'] } },
  // 碼頭末端（插畫裡沒有畫船，標籤就掛在碼頭上）
  { id: 'boat', ...at(446, 500), link: { kind: 'route', path: ['ride'] } },
];
