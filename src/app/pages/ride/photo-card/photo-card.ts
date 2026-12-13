import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import type { Photo } from '../../../core/site/photos';
import { StampMark } from '../../../shared/journal/stamp';
import type { PhotoScore } from '../../../core/site/photo-score';

/** 剛拍好的一張：存好的照片、分數、挑好的那句評語 */
export interface Shot {
  photo: Photo;
  result: PhotoScore;
  line: string;
}

/**
 * 評分卡：按完快門跳出來。小張的照片、幾分幾顆星、主角是誰、一條條加減分、一句毒舌評語。
 * 底下三顆：貼進照片書（書滿了就按不下去）、先收著（留在底片匣）、丟掉。
 */
@Component({
  selector: 'app-photo-card',
  imports: [StampMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', 'aria-live': 'polite' },
  templateUrl: './photo-card.html',
  styleUrl: './photo-card.css',
})
export class PhotoCard {
  protected readonly i18n = inject(I18n);
  readonly shot = input.required<Shot>();
  /** 這座島的照片書貼滿了 */
  readonly full = input(false);
  readonly paste = output<void>();
  readonly keep = output<void>();
  readonly discard = output<void>();

  /** 主角叫什麼：景點的名字，或史萊姆、寶箱怪、小帆船… */
  protected readonly subject = computed(() => {
    const main = this.shot().result.main;
    const r = this.i18n.t().ride;
    if (!main) return null;
    if (main.kind === 'spot') return (r.spots as Record<string, string>)[main.id ?? ''] ?? null;
    if (main.kind === 'thing')
      return (r.score.subjects as Record<string, string>)[main.id ?? ''] ?? r.score.subjects.thing;
    return r.score.subjects[main.kind];
  });

  /** 列出來的評語：加減分最多的四條（「拍到主角」那條不用講） */
  protected readonly notes = computed(() =>
    this.shot()
      .result.notes.filter((n) => n.key !== 'subject' && n.points !== 0)
      .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
      .slice(0, 4),
  );

  protected stars(n: number): string {
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }
}
