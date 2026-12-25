import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import {
  collected,
  dailyWishes,
  drewToday,
  loadState,
  recordWish,
  rollD20,
  saveState,
  today,
  type WishState,
} from '../../../core/site/wish-store';
import {
  BANDS,
  GROUP_NAMES,
  loadFortune,
  WISH_GROUPS,
  WISHES,
  bandOf,
} from '../../../core/site/wishes';

/**
 * 骰子廣場的許願池：選願望 → 丟骰子（場景演骰子飛進洞、D20 狂轉）→ 揭曉點數和籤 → 收進籤簿。
 * 一天一次，紀錄在訪客自己的瀏覽器（wish-store.ts）。籤文是編碼過的小檔案，抽到才下載、解開。
 */
type View = 'pick' | 'throwing' | 'card' | 'book';

@Component({
  selector: 'app-ride-wish',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.quiet]': "view() === 'throwing'" },
  templateUrl: './ride-wish.html',
  styleUrl: './ride-wish.css',
})
export class RideWish {
  protected readonly i18n = inject(I18n);
  /** 要丟了：點數，和「揭曉」的開關（場景的動畫演完才叫） */
  readonly cast = output<{ roll: number; reveal: () => void }>();
  readonly closed = output<void>();
  /** 丟到 20：這一天廣場閃閃發光（頁面存起來、告訴場景） */
  readonly lucky = output<void>();

  protected readonly day = today();
  protected readonly state = signal<WishState>(loadState());
  protected readonly view = signal<View>('pick');
  protected readonly fortune = signal<string | null>(null);
  protected readonly failed = signal(false);
  protected readonly shownRoll = signal(0);
  protected readonly shownWish = signal<string | null>(null);

  protected readonly wishes = computed(() => dailyWishes(this.day));
  protected readonly done = computed(() => drewToday(this.state(), this.day));
  protected readonly count = computed(() => collected(this.state()));
  protected readonly groups = WISH_GROUPS;
  protected readonly allWishes = WISHES;
  protected readonly bands = BANDS;
  protected readonly groupNames = GROUP_NAMES;

  protected get t() {
    return this.i18n.t().ride.wish;
  }

  protected wishName(id: string | null): string {
    const w = WISHES.find((x) => x.id === id);
    return w ? w.name[this.i18n.lang()] : '';
  }

  protected inGroup(group: string) {
    return WISHES.filter((w) => w.group === group);
  }

  protected bandLabel(band: number): string {
    const [lo, hi] = BANDS[band]!;
    return lo === hi ? `${lo}` : `${lo}–${hi}`;
  }

  protected has(id: string, band: number): boolean {
    return !!this.state().book[id]?.includes(band);
  }

  /** 選了願望：丟骰子。紀錄先寫下去（重新整理也不能再丟） */
  protected throwFor(id: string): void {
    if (this.done() || this.view() !== 'pick') return;
    const roll = rollD20();
    const next = recordWish(this.state(), this.day, id, roll);
    this.state.set(next);
    saveState(next);
    this.shownWish.set(id);
    this.shownRoll.set(roll);
    this.fortune.set(null);
    this.failed.set(false);
    this.view.set('throwing');
    this.cast.emit({
      roll,
      reveal: () => {
        this.view.set('card');
        void this.show(id, bandOf(roll));
        if (roll === 20) this.lucky.emit();
      },
    });
  }

  /** 再看一次今天的籤 */
  protected showToday(): void {
    const { wishId, roll } = this.state();
    if (!wishId || !roll) return;
    this.shownWish.set(wishId);
    this.shownRoll.set(roll);
    this.view.set('card');
    void this.show(wishId, bandOf(roll));
  }

  /** 籤簿裡點一格 */
  protected openSlot(id: string, band: number): void {
    if (!this.has(id, band)) return;
    this.shownWish.set(id);
    this.shownRoll.set(BANDS[band]![0]);
    this.view.set('card');
    void this.show(id, band);
  }

  private async show(id: string, band: number): Promise<void> {
    this.fortune.set(null);
    this.failed.set(false);
    try {
      const text = await loadFortune(id, band);
      this.fortune.set(text[this.i18n.lang()]);
    } catch {
      this.failed.set(true);
    }
  }

  protected showBook(): void {
    this.view.set('book');
  }

  protected backToPick(): void {
    this.view.set('pick');
  }

  /** 揭曉那張卡上的點數文字（點數是一段時顯示整段，例如籤簿裡的 2–6） */
  protected get rollText(): string {
    return `${this.shownRoll()}`;
  }

  protected get lucky20(): boolean {
    return this.view() === 'card' && this.shownRoll() === 20 && this.state().roll === 20;
  }

  protected get choke(): boolean {
    return this.view() === 'card' && this.shownRoll() === 1 && this.state().roll === 1;
  }
}
