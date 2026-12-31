import { Route, Routes } from '@angular/router';
import { newsIndexResolver, newsPostResolver } from './core/content/news.resolvers';
import { DEFAULT_LANG } from './core/i18n/langs';
import { langMatch, langResolver } from './core/i18n/lang.routing';
import { isOpenIsland, isRideIsland, SEA_ISLANDS, SEA_OPEN } from './core/site/ride';
import { IslandPage } from './pages/island/island';

/** 還沒開放的離島 */
const CLOSED_ISLANDS = SEA_ISLANDS.filter((island) => !isOpenIsland(island));

/** 還沒開放、要導回首頁的路徑（相對於 /<lang>/）；/ride/ 是抽島的，一座離島都沒開就沒得抽 */
const CLOSED_RIDE_PATHS = [
  ...(SEA_OPEN ? [] : ['ride']),
  ...CLOSED_ISLANDS.map((island) => `ride/${island}`),
];

/**
 * 網址結構：/<lang>/、/<lang>/games/<slug>/、/<lang>/works/（舊作展）、/<lang>/news/、/<lang>/news/<slug>/、/<lang>/ride/<島>/
 * （/<lang>/ride/ 是出海：瀏覽器在這裡抽一座島再換到那座島的網址）
 * 首頁直接載入，其餘頁面都是延遲載入。
 * 還沒開放的離島（不在 OPEN_SEA 裡）網址導回首頁；一座都沒開時 /<lang>/ride/ 也是。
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
      // 小帆船還沒營業：出海（抽島）和離島的網址（書籤、分享、挑戰連結）都導回首頁。
      // - 每座島各寫一條固定的路徑，不用 canMatch 判斷：預先產生頁面時不會跑 canMatch，
      //   用 :island 加守門員的話，連本島 /ride/home/ 都會被當成導向頁
      // - 放在 :lang 底下、用相對導向（'' 就是 /<lang>/），語言交給父路由的 langMatch 檢查。
      //   同一條路由不能同時寫 redirectTo 和 canMatch（開發模式會報 NG04014）
      ...CLOSED_RIDE_PATHS.map((path): Route => ({ path, pathMatch: 'full', redirectTo: '' })),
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
        // 作品陳列館：大廳，通往小島的成長和葉山的舊作
        path: 'works',
        loadComponent: () => import('./pages/museum/museum').then((m) => m.MuseumPage),
      },
      {
        path: 'works/early',
        loadComponent: () => import('./pages/works/works').then((m) => m.WorksPage),
      },
      {
        path: 'works/island-growth',
        loadComponent: () =>
          import('./pages/island-growth/island-growth').then((m) => m.IslandGrowthPage),
      },
      {
        // 島主的信件桌：看訪客寄來的信，不放任何連結
        path: 'mailroom',
        loadComponent: () => import('./pages/mailroom/mailroom').then((m) => m.MailroomPage),
      },
      {
        path: 'delete-data',
        loadComponent: () =>
          import('./pages/delete-data/delete-data').then((m) => m.DeleteDataPage),
      },
      {
        path: 'privacy',
        loadComponent: () => import('./pages/privacy/privacy').then((m) => m.PrivacyPage),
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
