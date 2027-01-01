import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { mailDay, MAILBOX_OPEN } from '../../core/site/mailbox';
import {
  cleanInitials,
  CONTACT_MAX,
  type DataRequest,
  missing,
  NOTE_MAX,
  REQUEST_KINDS,
  type RequestKind,
} from '../../core/site/requests';
import { Visitors } from '../../core/site/visitors';
import { PageShell } from '../../shared/page-shell';
import { DELETE_DATA } from './delete-data-text';

/** 還沒開放的東西不列出來 */
const HIDDEN: Partial<Record<RequestKind, boolean>> = {
  letter: !MAILBOX_OPEN,
};
/** 今天送過了（第幾天），規則一天只收一份 */
const SENT_KEY = 'hayama.requests.sent';

/**
 * 刪除我的資料：這台裝置留下的按一下就收回；自己刪不到的填表單，送到島主的信件桌（mailroom）。
 */
@Component({
  selector: 'app-delete-data',
  imports: [PageShell, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './delete-data.html',
  styleUrl: './delete-data.css',
})
export class DeleteDataPage {
  private readonly visitors = inject(Visitors);
  protected readonly i18n = inject(I18n);
  protected readonly text = computed(() => DELETE_DATA[this.i18n.lang()]);
  protected readonly kinds = REQUEST_KINDS.filter((k) => !HIDDEN[k]);
  protected readonly noteMax = NOTE_MAX;
  protected readonly contactMax = CONTACT_MAX;

  protected readonly here = signal<'idle' | 'working' | 'done' | 'failed'>('idle');
  protected readonly draft = signal<DataRequest>({
    kind: 'plate',
    initials: '',
    note: '',
    contact: '',
  });
  protected readonly status = signal<
    'idle' | 'sending' | 'sent' | 'limit' | 'failed' | 'needInitials' | 'needNote'
  >('idle');

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const { title, lead } = this.text();
      seo.set({ path: 'delete-data', title, description: lead });
    });
  }

  protected edit(change: Partial<DataRequest>): void {
    this.draft.update((d) => ({ ...d, ...change }));
    if (this.status() !== 'sending') this.status.set('idle');
  }

  protected pick(kind: string): void {
    this.edit({ kind: this.kinds.find((k) => k === kind) ?? 'other' });
  }

  /** 字元邊打邊收乾淨，格子裡看到的就是會送出的 */
  protected spell(box: HTMLInputElement): void {
    box.value = cleanInitials(box.value);
    this.edit({ initials: box.value });
  }

  protected async takeBack(): Promise<void> {
    this.here.set('working');
    try {
      await this.visitors.takeBackHere();
      this.here.set('done');
    } catch (err) {
      console.warn('收不回來', err);
      this.here.set('failed');
    }
  }

  protected async send(): Promise<void> {
    if (this.status() === 'sending') return;
    const { initials, ...rest } = this.draft();
    const request = { ...rest, initials: rest.kind === 'plate' ? initials : '' };
    const lack = missing(request);
    if (lack) return this.status.set(lack === 'initials' ? 'needInitials' : 'needNote');
    const today = mailDay(Date.now());
    if (localStorage.getItem(SENT_KEY) === String(today)) return this.status.set('limit');
    this.status.set('sending');
    try {
      await this.visitors.sendRequest(today, request);
      localStorage.setItem(SENT_KEY, String(today));
      this.draft.set({ kind: request.kind, initials: '', note: '', contact: '' });
      this.status.set('sent');
    } catch (err) {
      console.warn('申請送不出去', err);
      this.status.set('failed');
    }
  }
}
