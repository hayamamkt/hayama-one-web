import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import type { Stamp } from '../../core/site/stamp';

/**
 * 蓋在照片上的紅色圓印章（稀有的事：史萊姆大量發生、夕陽、日出）：上面「稀有」、中間是哪一種、底下日期。
 * 印章是蓋在白色相紙上的，所以顏色固定，不跟主題變。大小跟著外面的字級（font-size）縮放。
 */
@Component({
  selector: 'app-stamp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
  template: `
    @let s = i18n.t().ride.stamp;
    <b>{{ s.rare }}</b>
    <span>{{ s[stamp()] }}</span>
    <small>{{ date() }}</small>
  `,
  styles: `
    :host {
      display: grid;
      place-content: center;
      justify-items: center;
      width: 6.4em;
      aspect-ratio: 1;
      border: 0.22em double #c8323a;
      border-radius: 50%;
      color: #c8323a;
      rotate: -14deg;
      background: rgb(255 250 244 / 0.82); /* 晚上拍的照片黑漆漆，墊一層紙色才看得到紅色 */
      opacity: 0.92;
      line-height: 1.15;
      text-align: center;
      pointer-events: none;
    }
    b {
      font-size: 1.25em;
      font-weight: 900;
      letter-spacing: 0.15em;
    }
    span {
      max-width: 5.4em;
      font-size: 0.62em;
      font-weight: 800;
    }
    small {
      font: 700 0.6em var(--font-latin);
    }
  `,
})
export class StampMark {
  protected readonly i18n = inject(I18n);
  readonly stamp = input.required<Stamp>();
  /** 拍照的時間（毫秒） */
  readonly taken = input.required<number>();

  protected readonly date = computed(() => {
    const d = new Date(this.taken());
    return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
  });

  protected readonly label = computed(() => {
    const s = this.i18n.t().ride.stamp;
    return `${s.rare} ${s[this.stamp()]} ${this.date()}`;
  });
}
