import { Injectable, computed, inject, resource } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { Content } from './content';
import type { NewsSummary } from './news';

/**
 * 最新消息的文章清單（跟著目前的語言），給公告鈕和首頁的公告欄卡片共用：
 * 同一頁好幾個地方要用，也只抓一次。預渲染時讀到的會經過 TransferState 帶到瀏覽器。
 */
@Injectable({ providedIn: 'root' })
export class LatestNews {
  private readonly content = inject(Content);
  private readonly lang = inject(I18n).lang;

  private readonly index = resource({
    params: () => this.lang(),
    loader: ({ params }) => this.content.newsIndex(params),
    defaultValue: [],
  });

  /** 新到舊；還沒載到、載不到都是空的 */
  readonly posts = computed<readonly NewsSummary[]>(() =>
    this.index.hasValue() ? this.index.value() : [],
  );
}
