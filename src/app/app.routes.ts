import { Routes } from '@angular/router';
import { newsIndexResolver, newsPostResolver } from './core/content/news.resolvers';
import { DEFAULT_LANG } from './core/i18n/langs';
import { langMatch, langResolver } from './core/i18n/lang.routing';
import { IslandPage } from './pages/island/island';

/**
 * 網址結構：/<lang>/、/<lang>/games/<slug>/、/<lang>/news/、/<lang>/news/<slug>/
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
