import { Routes } from '@angular/router';
import { newsIndexResolver, newsPostResolver } from './core/content/news.resolvers';
import { DEFAULT_LANG } from './core/i18n/langs';
import { langMatch, langResolver } from './core/i18n/lang.routing';
import { isRideIsland } from './core/site/ride';
import { IslandPage } from './pages/island/island';

/**
 * 網址結構：/<lang>/、/<lang>/games/<slug>/、/<lang>/news/、/<lang>/news/<slug>/、/<lang>/ride/<島>/
 * （/<lang>/ride/ 是出海：瀏覽器在這裡抽一座島再換到那座島的網址）
 * 首頁直接載入，其餘頁面都是延遲載入。
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: DEFAULT_LANG },
  {
    path: '404',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
  {
    path: ':lang',
    canMatch: [langMatch],
    resolve: { lang: langResolver },
    children: [
      { path: '', component: IslandPage },
      {
        path: 'games/breakout-fever-forever',
        loadComponent: () => import('./pages/games/breakout/breakout').then((m) => m.BreakoutPage),
      },
      {
        path: 'games/sigiroll-chronicles',
        loadComponent: () => import('./pages/games/sigiroll/sigiroll').then((m) => m.SigirollPage),
        resolve: { news: newsIndexResolver },
      },
      {
        path: 'games/not-in-the-job-description',
        loadComponent: () => import('./pages/games/ninmei/ninmei').then((m) => m.NinmeiPage),
      },
      {
        path: 'news',
        loadComponent: () => import('./pages/news/news-list').then((m) => m.NewsListPage),
        resolve: { news: newsIndexResolver },
      },
      {
        // 出海：還沒決定去哪座島，RidePage 會抽一座
        path: 'ride',
        loadComponent: () => import('./pages/ride/ride').then((m) => m.RidePage),
      },
      {
        // 出海騎車：只認得 RIDE_ISLANDS 裡的島，其他的掉到 404
        path: 'ride/:island',
        canMatch: [
          (_route: unknown, segments: { path: string }[]) => isRideIsland(segments[1]?.path),
        ],
        loadComponent: () => import('./pages/ride/ride').then((m) => m.RidePage),
      },
      {
        path: 'news/:slug',
        loadComponent: () => import('./pages/news/news-post').then((m) => m.NewsPostPage),
        resolve: { post: newsPostResolver },
      },
    ],
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
