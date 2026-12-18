import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { castLabel, commentLine } from '../../core/site/photo-lines';
import { starsOf } from '../../core/site/photo-score';
import type { Photo } from '../../core/site/photos';

/**
 * 成績單：照片書裡一張照片當初的評分。幾分幾顆星、主角、每一條加減分、那句評語（跟評分卡同一句）。
 * 以前的明信片搬過來的沒有分數，就說一聲。
 *
 * fixed：高度由外面決定（底片匣用），加減分有幾條都一樣高，條數太多就在清單裡捲；
 * 不然點不同張照片，整個對話框會跟著一伸一縮。
 */
@Component({
  selector: 'app-score-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.fixed]': 'fixed()' },
  template: `
    @let j = i18n.t().ride.journal;
    @let s = i18n.t().ride.score;
    @let p = photo();
    @if (p.score === null) {
      <p class="none">{{ j.noScore }}</p>
    } @else {
      <p class="score">
        <b>{{ p.score }}</b> {{ s.points }}
        <span class="stars">{{ stars() }}</span>
      </p>
      @if (subject(); as name) {
        <p class="subject">📍 {{ name }}</p>
      }
      @if (cast(); as c) {
        <p class="cast">
          <span class="tag">{{ s.cast }}</span> {{ c }}
        </p>
      }
      <ul>
        @for (n of notes(); track n.key) {
          <li [class.minus]="n.points < 0">
            <span>{{ s.notes[n.key] }}</span>
            <b>{{ n.points > 0 ? '+' : '' }}{{ n.points }}</b>
          </li>
        }
      </ul>
      @if (line(); as l) {
        <p class="line">「{{ l }}」</p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 13px;
    }
    :host(.fixed) {
      display: flex;
      flex-direction: column;
    }
    :host(.fixed) ul {
      flex: 1 1 0;
      min-height: 0;
      overflow-y: auto;
    }
    p {
      margin: 0;
    }
    .score {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-weight: 800;
    }
    .score b {
      font-size: 26px;
      line-height: 1;
      color: var(--link);
    }
    .stars {
      margin-left: auto;
      color: #f2a33b;
      letter-spacing: 1px;
    }
    .subject {
      margin-top: 2px;
      font-weight: 700;
    }
    .cast {
      margin-top: 2px;
      font-size: 12px;
      color: rgb(var(--ink-rgb) / 0.75);
    }
    .cast .tag {
      display: inline-block;
      margin-right: 2px;
      padding: 0 6px;
      border: 1px solid rgb(var(--ink-rgb) / 0.3);
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }
    ul {
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 0;
      border-bottom: 1px dashed rgb(var(--ink-rgb) / 0.15);
    }
    li b {
      color: #2e9e5b;
    }
    li.minus b {
      color: #d9483b;
    }
    .line {
      margin-top: 6px;
      font-weight: 700;
      font-style: italic;
    }
    .none {
      opacity: 0.7;
    }
  `,
})
export class ScoreSheet {
  protected readonly i18n = inject(I18n);
  readonly photo = input.required<Photo>();
  /** 高度固定，由外面給 */
  readonly fixed = input(false, { transform: booleanAttribute });

  protected readonly stars = computed(() => {
    const n = starsOf(this.photo().score ?? 0);
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  });

  /** 主角：景點的名字，或史萊姆、寶箱怪（一片向日葵、一群史萊姆加「×幾」） */
  protected readonly subject = computed(() => {
    const { subject: id, cast } = this.photo();
    if (!id) return null;
    return castLabel(this.i18n.t().ride, cast[0]?.id === id ? cast[0] : { id, n: 1 });
  });

  /** 入鏡清單（主角以外的）；以前存的照片沒有 */
  protected readonly cast = computed(() => {
    const { subject, cast } = this.photo();
    const r = this.i18n.t().ride;
    return cast
      .filter((m, i) => !(i === 0 && m.id === subject))
      .map((m) => castLabel(r, m))
      .join(' · ');
  });

  /** 每一條加減分，分數多的在前（「拍到主角」那條不用講） */
  protected readonly notes = computed(() =>
    this.photo()
      .notes.filter((n) => n.key !== 'subject' && n.points !== 0)
      .sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
  );

  protected readonly line = computed(() => {
    const p = this.photo();
    if (!p.comment) return '';
    return commentLine(this.i18n.t().ride, this.i18n.lang(), p.comment, p.cast, p.taken);
  });
}
