import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { noticeDate } from '../../core/site/notices';
import { NoticeBoard } from './notice-board';
import { Icon } from '../icon';

/**
 * 公告鈕：一顆擴音器圓鈕，點開往下掉一張小卡，列出最近五則公告（最新消息的新文章也算一則）。
 * 有還沒看過的公告，圓鈕右上角多一顆「N」小圓；打開就算看過了，
 * 這次打開時才剛看到的那幾則，卡片裡標一個「新」。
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

  private readonly board = inject(NoticeBoard);
  protected readonly notices = this.board.notices;
  protected readonly unseen = this.board.unseen;
  protected readonly noticeDate = noticeDate;
  protected readonly open = signal(false);
  /** 這次打開時才第一次看到的（卡片裡標「新」） */
  protected readonly fresh = signal<readonly string[]>([]);

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.fresh.set(this.unseen());
    this.board.markAllSeen();
    this.open.set(true);
  }

  protected outside(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }
}
