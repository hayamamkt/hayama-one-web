import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import type { Letter } from '../../core/site/letters';
import { senderName, SenderStamp } from './sender-stamp';

/** 一張信紙：右上角是寄信人的郵票，濕掉的信（wet）有水漬，波浪號包起來的字會糊掉 */
@Component({
  selector: 'app-letter-paper',
  imports: [SenderStamp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.wet]': 'letter().wet' },
  template: `
    <app-sender-stamp [from]="letter().from" />
    @for (line of lines(); track $index) {
      <p>
        @for (part of line; track $index) {
          <span [class.blur]="$odd">{{ part }}</span>
        }
      </p>
    }
    <p class="sign">{{ name() }}</p>
  `,
  styles: `
    /* 信紙深淺色都是米白的，字也固定用深色 */
    :host {
      --line: 32px;
      display: block;
      position: relative;
      padding: 24px 22px 20px;
      border-radius: 4px;
      background:
        repeating-linear-gradient(
            transparent 0 calc(var(--line) - 1px),
            rgb(27 39 51 / 0.13) calc(var(--line) - 1px) var(--line)
          )
          0 20px,
        #fffaf0;
      color: var(--ink-fixed);
      box-shadow: 0 4px 16px rgb(0 0 0 / 0.25);
      font-size: 17px;
      line-height: var(--line);
    }
    app-sender-stamp {
      float: right;
      margin: 0 0 8px 14px;
      rotate: 3deg;
    }
    p {
      margin: 0;
    }
    .sign {
      clear: both;
      text-align: right;
      font-weight: 900;
    }
    :host(.wet) {
      border-radius: 18px 7px 26px 9px / 9px 24px 8px 20px;
      background:
        radial-gradient(circle at 24% 34%, transparent 42px, #6fa8c455 45px, transparent 52px),
        radial-gradient(circle at 78% 72%, #8fc1d640 0 56px, #6fa8c466 60px, transparent 66px),
        radial-gradient(circle at 46% 96%, #8fc1d633 0 80px, #6fa8c44d 84px, transparent 92px),
        #eef3ee;
      rotate: -0.8deg;
    }
    :host(.wet) p {
      text-shadow: 0 0 2px rgb(27 39 51 / 0.35);
    }
    .blur {
      filter: blur(2.6px);
      opacity: 0.75;
    }
  `,
})
export class LetterPaper {
  private readonly i18n = inject(I18n);
  readonly letter = input.required<Letter>();

  /** 一行一段，再照波浪號切開：第奇數塊是糊掉的 */
  protected readonly lines = computed(() =>
    this.letter()
      .body[this.i18n.lang()].split('\n')
      .map((line) => line.split('~')),
  );
  protected readonly name = computed(() => senderName(this.i18n, this.letter().from));
}
