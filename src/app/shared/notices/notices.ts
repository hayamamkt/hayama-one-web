import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LatestNews } from '../../core/content/latest-news';
import { I18n } from '../../core/i18n/i18n';
import { noticeDate, noticeEntries, seenNotices } from '../../core/site/notices';
import { Icon } from '../icon';

/**
 * 公告鈕：一顆擴音器圓鈕，點開往下掉一張小卡，列出最近五則公告（最新消息的新文章也算一則）。
 * 有還沒看過的公告，圓鈕右上角多一顆「N」小圓；打開就算看過了，
 * 這次打開時才剛看到的那幾則，卡片裡標一個「新」。
 *
 * 有還沒看過的公告時，圓鈕底下先彈出一條小橫幅，直接寫最新一則的標題，不用點開卡片；
 * 點橫幅會去那則的連結，按 ✕ 就收起來，看過的不會再彈。
 *
 * 小卡用 position: absolute 對齊「最近一個有定位的祖先」的右緣：
 * 首頁把公告鈕和選單一起包在 .bar 裡（position: relative），手機上小卡才不會跑出畫面左邊。
 * 點外面、按 Esc、再按一次圓鈕都會收起來。
 */
@Component({
  selector: 'app-notices',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'outside($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
  templateUrl: './notices.html',
  styleUrl: './notices.css',
})
export class Notices {
  protected readonly i18n = inject(I18n);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly news = inject(LatestNews);
  protected readonly notices = computed(() => noticeEntries(this.i18n.lang(), this.news.posts()));
  protected readonly noticeDate = noticeDate;
  protected readonly open = signal(false);
  /** 看過的公告 id（伺服器端讀不到瀏覽器，先當作都看過，N 不會先亮再滅） */
  private readonly seen = signal<readonly string[] | null>(null);
  /** 這次打開時才第一次看到的（卡片裡標「新」） */
  protected readonly fresh = signal<readonly string[]>([]);

  protected readonly unseen = computed(() => {
    const seen = this.seen();
    return seen
      ? this.notices()
          .filter((n) => !seen.includes(n.id))
          .map((n) => n.id)
      : [];
  });

  /** 外面的小橫幅：最新一則還沒看過的公告（卡片開著時不用再彈一次） */
  protected readonly banner = computed(() => {
    const id = this.unseen()[0];
    return !this.open() && id ? this.notices().find((n) => n.id === id) : undefined;
  });

  constructor() {
    afterNextRender(() => this.seen.set(seenNotices.get()));
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.fresh.set(this.unseen());
    seenNotices.add(this.notices().map((n) => n.id));
    this.seen.set(seenNotices.get());
    this.open.set(true);
  }

  /** 橫幅被關掉或點進去：所有公告都算看過，橫幅和 N 一起收掉 */
  protected dismiss(): void {
    seenNotices.add(this.notices().map((n) => n.id));
    this.seen.set(seenNotices.get());
  }

  protected outside(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }
}
