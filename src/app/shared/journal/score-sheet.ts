import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { pickLine, starsOf } from '../../core/site/photo-score';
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

  /** 主角：景點的名字，或史萊姆、寶箱怪 */
  protected readonly subject = computed(() => {
    const id = this.photo().subject;
    const r = this.i18n.t().ride;
    if (!id) return null;
    return (
      (r.spots as Record<string, string>)[id] ??
      (r.score.subjects as Record<string, string>)[id] ??
      r.score.subjects.thing // 模型裡新加、字典還沒有名字的東西
    );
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
    return pickLine(this.i18n.t().ride.score.comments[p.comment], p.taken);
  });
}
