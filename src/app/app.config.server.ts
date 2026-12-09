import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { ContentReader } from './core/content/content-reader';
import { FileContentReader } from './core/content/content-reader.server';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // 預渲染時直接讀檔，不需要 HTTP 伺服器
    { provide: ContentReader, useClass: FileContentReader },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
