import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import type { RideIsland } from '../../core/site/ride';
import { Icon } from '../icon';
import { StaleNote } from '../stale-note';
import { JournalBook } from './journal-book';

/**
 * 照片書：書本圓鈕。首頁和騎車頁都放一顆。
 *
 * 打開來的對話框（照片書、印刷編輯器、評分表）在 journal-book.ts，
 * 不是每個人都會翻，所以用 @defer 拆出去：瀏覽器閒下來先偷偷載，
 * 還沒載好就被按了，載好的那一刻再打開。首頁一開始要下載的程式就少一大塊。
 */
@Component({
  selector: 'app-journal',
  imports: [Icon, JournalBook, StaleNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './journal.html',
  styleUrl: './journal.css',
})
export class Journal {
  protected readonly i18n = inject(I18n);

  /** 一打開就翻到哪座島（騎車頁就是正在騎的那座） */
  readonly island = input<RideIsland | null>(null);

  /** 按過書本鈕了：@defer 從這一刻起一定要載本體 */
  protected readonly wanted = signal(false);
  /** 按了但本體還沒載好：載好就打開 */
  protected readonly pending = signal(false);
  private readonly book = viewChild<JournalBook>('book');

  constructor() {
    effect(() => {
      const book = this.book();
      if (book && untracked(this.pending)) {
        this.pending.set(false);
        book.show();
      }
    });
  }

  /** 打開照片書（也給騎車頁的快速鍵 B 用） */
  show(): void {
    this.wanted.set(true);
    const book = this.book();
    if (book) book.show();
    else this.pending.set(true);
  }
}
