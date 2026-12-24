import { afterNextRender, computed, inject, Injectable, signal } from '@angular/core';
import { LatestNews } from '../../core/content/latest-news';
import { I18n } from '../../core/i18n/i18n';
import { noticeEntries, seenNotices } from '../../core/site/notices';

/**
 * 公告「看過了沒」的唯一來源：公告鈕、外面的橫幅、島上公告欄的「新」徽章共用同一份，
 * 在哪裡看過，其他地方就一起收掉。
 */
@Injectable({ providedIn: 'root' })
export class NoticeBoard {
  private readonly i18n = inject(I18n);
  private readonly news = inject(LatestNews);

  readonly notices = computed(() => noticeEntries(this.i18n.lang(), this.news.posts()));
  /** 看過的公告 id（伺服器端讀不到瀏覽器，先當作都看過，N 不會先亮再滅） */
  private readonly seen = signal<readonly string[] | null>(null);

  /** 還沒看過的公告 id，新到舊 */
  readonly unseen = computed(() => {
    const seen = this.seen();
    return seen
      ? this.notices()
          .filter((n) => !seen.includes(n.id))
          .map((n) => n.id)
      : [];
  });

  constructor() {
    afterNextRender(() => this.seen.set(seenNotices.get()));
  }

  /** 目前列出的公告都算看過了 */
  markAllSeen(): void {
    seenNotices.add(this.notices().map((n) => n.id));
    this.seen.set(seenNotices.get());
  }
}
