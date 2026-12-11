import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { ORIGIN } from '../../core/i18n/langs';
import { type Postcard, postcardKey, Postcards } from '../../core/site/postcards';
import {
  bestRuns,
  CHALLENGE_PARAM,
  challengeValue,
  formatTime,
  HIDDEN_SPOTS,
  RIDE_ISLANDS,
  RIDE_SPOTS,
  RIDE_STAMPS,
  type RideIsland,
  type RideSpot,
} from '../../core/site/ride';
import { Icon } from '../icon';

/**
 * 旅行手帳：書本圓鈕＋打開來的對話框。騎腳踏車拍到的明信片，每座島一頁（本島在最前面）；
 * 沒拍到的位置是問號，還沒去過的島連名字都是問號，讓人想再出海。隱藏景點沒拍到之前連名字都不告訴你。
 * 點一張明信片放大，可以「寄給朋友」：手機用分享選單（LINE、IG），不支援分享檔案的瀏覽器就存成圖片。
 * 那座島有最佳紀錄的話，分享的網址順便變成挑戰連結。
 * 首頁和騎車頁都放一顆。
 */
@Component({
  selector: 'app-journal',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './journal.html',
  styleUrl: './journal.css',
})
export class Journal {
  protected readonly i18n = inject(I18n);
  private readonly postcards = inject(Postcards);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly islands = RIDE_ISLANDS;
  protected readonly spots = RIDE_SPOTS;
  protected readonly stamps = RIDE_STAMPS;
  protected readonly viewing = signal<Postcard | null>(null);
  /** 每座島的最佳紀錄（打開手帳時讀） */
  protected readonly best = signal<Partial<Record<RideIsland, number>>>({});
  protected readonly formatTime = formatTime;
  /** 這個瀏覽器能不能把圖片丟進分享選單（不能就改成存檔） */
  protected readonly canShare = signal(false);

  protected readonly total = Object.values(RIDE_SPOTS).reduce((n, list) => n + list.length, 0);
  protected readonly count = computed(() => this.postcards.cards().size);

  protected open(): void {
    void this.postcards.load();
    this.best.set(bestRuns.all());
    this.canShare.set(
      typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [new File([''], 'test.jpg', { type: 'image/jpeg' })] }),
    );
    this.viewing.set(null);
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** 點到對話框外面（backdrop）就關掉 */
  protected backdrop(e: MouseEvent): void {
    if (e.target === this.dialog().nativeElement) this.close();
  }

  /** 隱藏景點：沒拍到之前只寫「隱藏景點」，不告訴你在哪 */
  protected hidden(spot: RideSpot): boolean {
    return HIDDEN_SPOTS.includes(spot);
  }

  protected card(island: RideIsland, spot: RideSpot): Postcard | undefined {
    return this.postcards.cards().get(postcardKey(island, spot));
  }

  protected known(island: RideIsland): boolean {
    return (
      this.postcards.visited().has(island) ||
      RIDE_SPOTS[island].some((spot) => this.card(island, spot))
    );
  }

  protected async send(card: Postcard): Promise<void> {
    const r = this.i18n.t().ride;
    const name = `hayama-${card.island}-${card.spot}.jpg`;
    const file = new File([card.image], name, { type: card.image.type || 'image/jpeg' });
    if (this.canShare()) {
      const best = this.best()[card.island];
      let text = r.journal.share
        .replace('{island}', r.islands[card.island])
        .replace('{place}', r.spots[card.spot]);
      let url = `${ORIGIN}/${this.i18n.lang()}/ride/${card.island}/`;
      if (best) {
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
    a.href = card.url;
    a.download = name;
    a.click();
  }
}
