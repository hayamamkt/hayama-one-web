import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { isLive } from '../../core/site/live';
import { sentenceOf } from '../../core/site/letters';
import { demoNote, MAILBOX_PARAM, type SentNote } from '../../core/site/mailbox';
import { HOME_ISLAND } from '../../core/site/ride';
import type { RequestKind, SentRequest } from '../../core/site/requests';
import { type FoundPlate, Visitors } from '../../core/site/visitors';
import { PageShell } from '../../shared/page-shell';

/** 這台瀏覽器上次看到哪一封（時間），之後寄來的標成新的 */
const SEEN_KEY = 'hayama.mailroom.seen';
/** 試看時的假信 */
const SAMPLES: readonly SentNote[] = [
  { id: 'a', name: '小明', where: 0, saw: 6, felt: 7, at: 0 },
  { id: 'b', name: '不想具名的石頭', where: 3, saw: 1, felt: 6, at: 0 },
  { id: 'c', name: 'Mika', where: 5, saw: 4, felt: 1, at: 0 },
];

const SAMPLE_REQUEST: SentRequest = {
  id: 'r',
  kind: 'plate',
  initials: 'YAM',
  note: '換手機了，大概 83 秒那塊',
  contact: 'someone@example.com',
  at: 0,
};
const KINDS: Readonly<Record<RequestKind, string>> = {
  plate: '秒數牌',
  ride: '騎過的身影',
  resident: '島民證',
  letter: '寄來的信',
  other: '其他或問題',
};

/**
 * 島主的信件桌：訪客寄來的信，和請我刪資料的申請。只有島主會用，沒有任何地方連過來，所以只寫中文。
 * 看不看得到由資料庫規則決定（後台的 judges）。
 */
@Component({
  selector: 'app-mailroom',
  imports: [PageShell, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mailroom.html',
  styleUrl: './mailroom.css',
})
export class MailroomPage {
  private readonly visitors = inject(Visitors);
  protected readonly demo: boolean;
  /** locked 是資料庫不給看 */
  protected readonly state = signal<'idle' | 'reading' | 'done' | 'locked' | 'failed'>('idle');
  protected readonly uid = signal<string | null>(null);
  protected readonly notes = signal<readonly SentNote[]>([]);
  /** 上次看到的時間 */
  protected readonly seen = signal(0);
  /** 正在問要不要丟掉的那封 */
  protected readonly asking = signal<string | null>(null);
  protected readonly dropFailed = signal(false);
  protected readonly sentenceOf = sentenceOf;
  protected readonly kinds = KINDS;
  protected readonly requests = signal<readonly SentRequest[]>([]);
  /** 照字元找到的牌子，是哪份申請的 */
  protected readonly found = signal<{ id: string; plates: readonly FoundPlate[] } | null>(null);

  constructor() {
    inject(Meta).updateTag({ name: 'robots', content: 'noindex' });
    this.demo =
      typeof location !== 'undefined' &&
      !isLive() &&
      inject(ActivatedRoute).snapshot.queryParamMap.has(MAILBOX_PARAM);
  }

  protected async open(): Promise<void> {
    this.state.set('reading');
    try {
      const [notes, requests] = this.demo
        ? [samples(), [{ ...SAMPLE_REQUEST, at: Date.now() }]]
        : await this.fetch();
      this.found.set(null);
      this.requests.set(requests);
      this.seen.set(Number(localStorage.getItem(SEEN_KEY)) || 0);
      if (!this.demo && notes[0]) localStorage.setItem(SEEN_KEY, String(notes[0].at));
      this.notes.set(notes);
      this.state.set('done');
    } catch (err) {
      console.warn('信讀不到', err);
      this.state.set(String(err).includes('403') ? 'locked' : 'failed');
    }
  }

  protected async drop(id: string): Promise<void> {
    this.asking.set(null);
    await this.attempt(async () => {
      if (!this.demo) await this.visitors.dropNote(HOME_ISLAND, id);
      this.notes.update((all) => all.filter((n) => n.id !== id));
    });
  }

  /** 處理好了，連申請一起刪掉 */
  protected async finish(id: string): Promise<void> {
    this.asking.set(null);
    await this.attempt(async () => {
      if (!this.demo) await this.visitors.dropRequest(id);
      this.requests.update((all) => all.filter((r) => r.id !== id));
    });
  }

  protected async find({ id, initials }: SentRequest): Promise<void> {
    await this.attempt(async () => {
      const plates = await this.visitors.platesNamed(HOME_ISLAND, initials);
      this.found.set({ id, plates });
    });
  }

  protected async takeDown(uid: string): Promise<void> {
    this.asking.set(null);
    await this.attempt(async () => {
      if (!this.demo) await this.visitors.dropPlate(HOME_ISLAND, uid);
      this.found.update((f) => f && { ...f, plates: f.plates.filter((p) => p.uid !== uid) });
    });
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    this.dropFailed.set(false);
    try {
      await work();
    } catch (err) {
      console.warn('信件桌', err);
      this.dropFailed.set(true);
    }
  }

  private async fetch(): Promise<[SentNote[], SentRequest[]]> {
    this.uid.set(await this.visitors.me(true));
    return Promise.all([this.visitors.notes(HOME_ISLAND), this.visitors.requests()]);
  }
}

/** 假信加上自己試寄的那封 */
function samples(): SentNote[] {
  const mine = demoNote();
  const now = Date.now();
  const fake = SAMPLES.map((n, i) => ({ ...n, at: now - (i + 1) * 5 * 60 * 60 * 1000 }));
  return mine ? [mine, ...fake] : fake;
}
