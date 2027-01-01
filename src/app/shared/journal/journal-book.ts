import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { ORIGIN } from '../../core/i18n/langs';
import {
  bookPages,
  bookSize,
  PER_PAGE,
  type Photo,
  Photos,
  type Print,
} from '../../core/site/photos';
import {
  bestRuns,
  CHALLENGE_PARAM,
  challengeValue,
  formatTime,
  HOME_ISLAND,
  isOpenIsland,
  OPEN_ISLANDS,
  RIDE_STAMPS,
  type RideIsland,
} from '../../core/site/ride';
import { castName } from '../../core/site/photo-lines';
import { sightsOf } from '../../core/site/sights';
import { CharmCase } from '../../core/site/charms';
import { CharmPage } from '../charms/charm-page';
import { ScoreSheet } from './score-sheet';
import { PrintView } from './print';
import { PrintEditor } from './print-editor';

/**
 * 照片書的本體：打開來的對話框。書本圓鈕在 journal.ts，第一次要用時才載入這裡（@defer）。
 *
 * 一座島一本（上面一排是書架，還沒去過的島顏色淡一點），一開始都是空白的。
 * 沒開放的島整本收起來，也不說還有幾座；只剩一座島時連書架也不用擺。
 * 打開一本：上面是這座島拍到幾樣、總共幾樣（sights.ts）；點開才列出拍到過的，沒拍到的不透露，
 * 中間是一頁頁貼好的照片（一頁兩張，頁數跟著島上拍得到的種類；沒滿的話最後總有空位），下面是底片匣：拍了還沒貼的照片和分數，可以貼上或丟掉。
 * 上下兩塊固定，只有中間的書頁會捲。
 * 點書裡的照片可以調整（print-editor.ts）、寄給朋友。
 * 另一個分頁是這座島的吊飾（charm-page.ts）；拍到怪物、還沒換吊飾的照片，角落有個小吊飾記號。
 */
@Component({
  selector: 'app-journal-book',
  imports: [PrintView, PrintEditor, ScoreSheet, CharmPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './journal-book.html',
  styleUrl: './journal-book.css',
})
export class JournalBook {
  protected readonly i18n = inject(I18n);
  private readonly photos = inject(Photos);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly pagesList = viewChild<ElementRef<HTMLElement>>('pagesList');

  /** 一打開就翻到哪座島（騎車頁就是正在騎的那座） */
  readonly island = input<RideIsland | null>(null);

  protected readonly islands = OPEN_ISLANDS;
  protected readonly stamps = RIDE_STAMPS;
  protected readonly formatTime = formatTime;
  protected readonly castName = castName;
  protected readonly bookSize = computed(() => bookSize(this.open()));
  protected readonly bookPages = computed(() => bookPages(this.open()));
  /** 翻開的是哪一本 */
  protected readonly open = signal<RideIsland>('home');
  /** 看照片還是看吊飾 */
  protected readonly tab = signal<'photos' | 'charms'>('photos');
  protected readonly charms = inject(CharmCase);
  /** 正在調整的照片（id） */
  protected readonly editing = signal<string | null>(null);
  /** 底片匣裡點開看評分的那張 */
  protected readonly peek = signal<string | null>(null);
  /** 每座島的最佳紀錄（打開時讀） */
  protected readonly best = signal<Partial<Record<RideIsland, number>>>({});
  /** 這個瀏覽器能不能把圖片丟進分享選單（不能就改成存檔） */
  protected readonly canShare = signal(false);
  protected readonly count = this.photos.pasted;

  /** photos.book、roll 讀的是 signal，跟著照片變 */
  protected readonly book = computed(() => this.photos.book(this.open()));
  protected readonly roll = computed(() => this.photos.roll(this.open()));
  /** 這本貼滿了沒 */
  protected readonly full = computed(() => this.book().length >= this.bookSize());
  /** 一頁兩張；還沒滿就在最後留空位給下一張 */
  protected readonly pages = computed(() => {
    const list = this.book();
    const slots = Math.min(list.length + 1, this.bookSize());
    const pages: (Photo | null)[][] = [];
    for (let i = 0; i < slots; i += PER_PAGE) pages.push([list[i] ?? null, list[i + 1] ?? null]);
    return pages;
  });
  protected readonly edited = computed(() => {
    const id = this.editing();
    const book = this.book();
    const i = book.findIndex((p) => p.id === id);
    return i < 0 ? null : { photo: book[i], first: i === 0, last: i === book.length - 1 };
  });
  /** 這座島拍到過的，照清單的順序 */
  protected readonly found = computed(() => {
    const found = this.photos.found()[this.open()] ?? [];
    return sightsOf(this.open()).filter((id) => found.includes(id));
  });
  protected readonly total = computed(() => sightsOf(this.open()).length);

  /** 打開照片書（書本圓鈕呼叫） */
  show(): void {
    void this.photos.load();
    this.best.set(bestRuns.all());
    this.canShare.set(
      typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [new File([''], 'test.jpg', { type: 'image/jpeg' })] }),
    );
    const island = this.island();
    this.open.set(island && isOpenIsland(island) ? island : HOME_ISLAND);
    this.editing.set(null);
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** 點到對話框外面（backdrop）就關掉 */
  protected backdrop(e: MouseEvent): void {
    if (e.target === this.dialog().nativeElement) this.close();
  }

  protected known(island: RideIsland): boolean {
    return (
      this.photos.visited().has(island) ||
      [...this.photos.all().values()].some((p) => p.island === island)
    );
  }

  protected pick(island: RideIsland): void {
    if (!this.known(island)) return;
    this.open.set(island);
    this.editing.set(null);
  }

  /** 貼上之後捲到最後一頁，看得到剛貼的那張 */
  protected async paste(photo: Photo): Promise<void> {
    await this.photos.paste(photo.id);
    requestAnimationFrame(() => {
      const list = this.pagesList()?.nativeElement;
      list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
    });
  }

  protected async discard(photo: Photo): Promise<void> {
    if (this.editing() === photo.id) this.editing.set(null);
    await this.photos.discard(photo.id);
  }

  protected async unpaste(photo: Photo): Promise<void> {
    this.editing.set(null);
    await this.photos.unpaste(photo.id);
  }

  protected changed(photo: Photo, print: Print): Promise<void> {
    return this.photos.update(photo.id, print);
  }

  protected move(photo: Photo, step: -1 | 1): Promise<void> {
    return this.photos.move(photo.id, step);
  }

  protected async send(photo: Photo): Promise<void> {
    const r = this.i18n.t().ride;
    const name = `hayama-${photo.island}-${photo.taken}.jpg`;
    const file = new File([photo.image], name, { type: photo.image.type || 'image/jpeg' });
    if (this.canShare()) {
      const best = this.best()[photo.island];
      let text = r.journal.share.replace('{island}', r.islands[photo.island]);
      // 小帆船還沒營業時，離島的照片只附首頁的網址（朋友點了才不會撲空）
      const open = isOpenIsland(photo.island);
      let url = `${ORIGIN}/${this.i18n.lang()}/${open ? `ride/${photo.island}/` : ''}`;
      if (open && best) {
        text += ' ' + r.timer.journalShare.replace('{time}', formatTime(best));
        url += `?${CHALLENGE_PARAM}=${challengeValue(best)}`;
      }
      try {
        await navigator.share({ files: [file], text, url });
      } catch {
        // 取消分享不算錯
      }
      return;
    }
    const a = document.createElement('a');
    a.href = photo.url;
    a.download = name;
    a.click();
  }
}
