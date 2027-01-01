import {
  ChangeDetectionStrategy,
  Component,
  effect,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { StaleNote } from '../stale-note';
import { MailboxSheet } from './mailbox-sheet';

/** 部屋的信箱：頁面叫 show() 打開。信的內容不少，跟照片書一樣用 @defer 拆出去，閒下來先載好 */
@Component({
  selector: 'app-mailbox-door',
  imports: [MailboxSheet, StaleNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @defer (when wanted(); prefetch on idle) {
      <app-mailbox-sheet #sheet />
    } @error {
      @if (pending()) {
        <app-stale-note (closed)="pending.set(false)" />
      }
    }
  `,
  host: { style: 'display: contents' },
})
export class MailboxDoor {
  protected readonly wanted = signal(false);
  /** 按了但還沒載好：載好就打開 */
  protected readonly pending = signal(false);
  private readonly sheet = viewChild<MailboxSheet>('sheet');

  constructor() {
    effect(() => {
      const sheet = this.sheet();
      if (!sheet || !untracked(this.pending)) return;
      this.pending.set(false);
      sheet.show();
    });
  }

  show(): void {
    this.wanted.set(true);
    const sheet = this.sheet();
    if (sheet) sheet.show();
    else this.pending.set(true);
  }
}
