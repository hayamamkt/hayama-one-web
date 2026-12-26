import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { ISLAND_GROWTH, growthDays, growthImage } from '../../core/site/island-growth';
import { MuseumTabs } from '../../shared/museum-tabs';
import { PageShell } from '../../shared/page-shell';

/** 小島成長相簿：從建島到現在，一個版本一張，附前後對照滑桿和時間軸 */
@Component({
  selector: 'app-island-growth',
  imports: [PageShell, MuseumTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './island-growth.html',
  styleUrl: './island-growth.css',
})
export class IslandGrowthPage {
  protected readonly i18n = inject(I18n);
  protected readonly image = growthImage;
  protected readonly steps = ISLAND_GROWTH;
  protected readonly first = ISLAND_GROWTH[0];
  protected readonly latest = ISLAND_GROWTH[ISLAND_GROWTH.length - 1];
  protected readonly days = growthDays(ISLAND_GROWTH);

  /** 前後對照的滑桿位置（0–100，左邊是最初、右邊是現在） */
  protected readonly split = signal(50);

  /** 放大看的那一張（沒開就是 null） */
  protected readonly open = signal<number | null>(null);
  protected readonly current = computed(() => {
    const i = this.open();
    return i === null ? null : this.steps[i];
  });

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('lightbox');

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const t = this.i18n.t();
      seo.set({
        path: 'works/island-growth',
        title: t.growth.title,
        description: t.growth.description,
        image: growthImage(this.latest.image),
      });
    });
    effect(() => {
      const el = this.dialog()?.nativeElement;
      if (!el) return;
      if (this.open() !== null && !el.open) el.showModal();
      if (this.open() === null && el.open) el.close();
    });
  }

  /** 日期（YYYY-MM-DD）顯示成 MM/DD */
  protected md(date: string): string {
    return date.slice(5).replace('-', '/');
  }

  /** 這一張的日期跟上一張不一樣，才在時間軸上畫日期牌 */
  protected newDay(i: number): boolean {
    return i === 0 || this.steps[i - 1].date !== this.steps[i].date;
  }

  protected setSplit(event: Event): void {
    this.split.set(Number((event.target as HTMLInputElement).value));
  }

  protected show(i: number): void {
    this.open.set(i);
  }

  protected step(by: number): void {
    const i = this.open();
    if (i === null) return;
    this.open.set((i + by + this.steps.length) % this.steps.length);
  }

  protected close(): void {
    this.open.set(null);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') this.step(-1);
    if (event.key === 'ArrowRight') this.step(1);
  }
}
