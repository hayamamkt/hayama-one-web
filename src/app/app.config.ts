import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withRouterConfig,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { onViewTransitionCreated, providePageTransitionOrigin } from './core/page-transition';
import { ContentReader, FetchContentReader } from './core/content/content-reader';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      // 子路由也看得到 :lang，切換語言時新聞的 resolver 才會重新讀對應語言的資料
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      // 頁面開著時網站換了新版，下一頁的程式就抓不到了：直接向伺服器要那一頁，拿到的就是新版
      withNavigationErrorHandler(({ error, url }) => {
        if (/import|module|chunk/i.test(String(error))) globalThis.location?.assign(url);
      }),
      // 換頁的過場動畫（見 core/page-transition.ts）
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated }),
    ),
    providePageTransitionOrigin(),
    provideClientHydration(withEventReplay()),
    { provide: ContentReader, useClass: FetchContentReader },
  ],
};
