import { Injectable, PLATFORM_ID, TransferState, inject, makeStateKey } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import type { Lang } from '../i18n/langs';
import { ContentReader } from './content-reader';
import type { NewsPost, NewsSummary } from './news';

/**
 * 內容讀取的單一入口。預渲染時讀到的資料會放進 TransferState，
 * 瀏覽器接手（hydration）時直接拿來用，不會再抓一次。
 */
@Injectable({ providedIn: 'root' })
export class Content {
  private readonly reader = inject(ContentReader);
  private readonly state = inject(TransferState);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));

  async newsIndex(lang: Lang): Promise<NewsSummary[]> {
    return (await this.get<NewsSummary[]>(`news/index.${lang}.json`)) ?? [];
  }

  newsPost(lang: Lang, slug: string): Promise<NewsPost | null> {
    return this.get<NewsPost>(`news/${slug}.${lang}.json`);
  }

  private async get<T>(path: string): Promise<T | null> {
    const key = makeStateKey<T | null>(`content:${path}`);
    if (this.state.hasKey(key)) {
      const cached = this.state.get(key, null);
      this.state.remove(key);
      return cached;
    }
    let value: T | null = null;
    try {
      value = await this.reader.read<T>(path);
    } catch {
      value = null;
    }
    if (this.isServer) this.state.set(key, value);
    return value;
  }
}
