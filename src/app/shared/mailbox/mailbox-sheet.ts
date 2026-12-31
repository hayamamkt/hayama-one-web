import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { FRAME, letterById, PHRASES, type Sender } from '../../core/site/letters';
import {
  type Blank,
  BLANKS,
  type Mail,
  Mailbox,
  mailDay,
  NAME_MAX,
  REPLY,
  tidyName,
} from '../../core/site/mailbox';
import { HOME_ISLAND } from '../../core/site/ride';
import { Visitors } from '../../core/site/visitors';
import { Sfx } from '../sfx/sfx';
import { LetterPaper } from './letter-paper';
import { senderName, SenderStamp } from './sender-stamp';

/** 還沒選 */
const NONE = -1;

/** 信箱打開來：一疊信、拆開的那封、寫給島主的信 */
@Component({
  selector: 'app-mailbox-sheet',
  imports: [LetterPaper, SenderStamp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mailbox-sheet.html',
  styleUrl: './mailbox-sheet.css',
})
export class MailboxSheet {
  protected readonly i18n = inject(I18n);
  protected readonly box = inject(Mailbox);
  private readonly visitors = inject(Visitors);
  private readonly sfx = inject(Sfx);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly letterById = letterById;
  protected readonly blanks = BLANKS;
  protected readonly phrases = PHRASES;
  protected readonly nameMax = NAME_MAX;
  protected readonly frame = computed(() => FRAME[this.i18n.lang()]);

  protected readonly view = signal<'list' | 'letter' | 'write'>('list');
  /** 拆開的那封 */
  protected readonly opened = signal<Mail | null>(null);
  protected readonly name = signal('');
  protected readonly picks = signal<Readonly<Record<Blank, number>>>(blank());
  protected readonly state = signal<'edit' | 'busy' | 'sent' | 'failed'>('edit');
  protected readonly ready = computed(
    () => !!tidyName(this.name()) && BLANKS.every((b) => this.picks()[b] !== NONE),
  );

  show(): void {
    this.view.set('list');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** 點到對話框外面就關掉 */
  protected backdrop(e: MouseEvent): void {
    if (e.target === this.dialog().nativeElement) this.close();
  }

  protected nameOf(from: Sender): string {
    return senderName(this.i18n, from);
  }

  protected read(mail: Mail): void {
    this.sfx.play('card');
    this.opened.set(mail);
    this.view.set('letter');
    this.box.markRead(mail.key);
  }

  protected write(): void {
    this.view.set('write');
    if (this.state() === 'busy') return; // 上一封還在路上
    this.name.set(this.box.name());
    this.picks.set(blank());
    this.state.set('edit');
  }

  protected pick(b: Blank, e: Event): void {
    this.picks.update((p) => ({ ...p, [b]: Number((e.target as HTMLSelectElement).value) }));
  }

  protected rename(e: Event): void {
    this.name.set((e.target as HTMLInputElement).value);
  }

  protected async send(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.ready() || this.state() === 'busy') return;
    this.state.set('busy');
    try {
      const note = { name: tidyName(this.name()), ...this.picks() };
      if (!this.box.demo()) await this.visitors.sendNote(HOME_ISLAND, mailDay(Date.now()), note);
      this.box.sent(note);
      this.sfx.play('bell');
      this.state.set('sent');
    } catch (err) {
      console.warn('信寄不出去', err);
      this.state.set('failed');
    }
  }

  /** 噗溜剛回的那封 */
  protected readReply(): void {
    const reply = this.box.mail().find((m) => m.id === REPLY);
    if (reply) this.read(reply);
  }
}

const blank = (): Record<Blank, number> => ({ where: NONE, saw: NONE, felt: NONE });
