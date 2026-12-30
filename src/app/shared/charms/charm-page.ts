import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { CHARMS, CharmCase } from '../../core/site/charms';
import { isExtra } from '../../core/site/koko';
import { HOME_ISLAND, isOpenIsland, type RideIsland } from '../../core/site/ride';
import { CharmPic } from './charm-pic';

/** 照片書的吊飾分頁：這座島的吊飾一格一格，沒換到的是剪影；還沒開放的島只有問號 */
@Component({
  selector: 'app-charm-page',
  imports: [CharmPic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = i18n.t().ride.charms;
    @let lang = i18n.lang();
    @if (open()) {
      <p>
        {{ c.hint }}
        <b>{{ c.count.replace('{n}', '' + got()).replace('{max}', '' + charms().length) }}</b>
      </p>
      <ul>
        @for (charm of charms(); track charm.id) {
          @let has = box.has(charm.id);
          <li [class.got]="has">
            <app-charm-pic [charm]="charm.id" [shadow]="!has" />
            <span>{{ has ? charm.name[lang] : '？？？' }}</span>
          </li>
        }
        @for (id of extras(); track id) {
          <li class="got">
            <app-charm-pic [charm]="id" />
            <span>{{ c.extra }}</span>
          </li>
        }
      </ul>
    } @else {
      <p>{{ c.closed }}</p>
      <ul>
        @for (n of [1, 2, 3, 4, 5, 6]; track n) {
          <li><span class="mystery" aria-hidden="true">？</span></li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
      min-height: 0;
      overflow-y: auto;
    }
    p {
      margin: 0 0 12px;
      color: rgb(var(--ink-rgb) / 0.7);
      font-size: 14px;
    }
    b {
      margin-left: 6px;
      color: var(--link);
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* 跟照片那幾頁一樣的相簿紙：深淺色都一樣 */
    li {
      display: grid;
      justify-items: center;
      gap: 4px;
      padding: 12px 10px 10px;
      border: 2px dashed rgb(0 0 0 / 0.15);
      border-radius: 10px;
      background: #f3ead8;
      color: rgb(0 0 0 / 0.45);
      font-size: 14px;
      font-weight: 800;
      text-align: center;
    }
    li.got {
      border: 2px solid var(--siroll-500);
      color: #2b2f36;
    }
    app-charm-pic {
      width: min(100%, 110px);
    }
    .mystery {
      display: grid;
      place-items: center;
      height: 110px;
      font-size: 44px;
    }
  `,
})
export class CharmPage {
  protected readonly i18n = inject(I18n);
  protected readonly box = inject(CharmCase);
  readonly island = input.required<RideIsland>();
  protected readonly open = computed(() => isOpenIsland(this.island()));
  protected readonly charms = computed(() => CHARMS.filter((c) => c.island === this.island()));
  protected readonly got = computed(() => this.box.count(this.island()));
  protected readonly extras = computed(() =>
    this.island() === HOME_ISLAND ? this.box.owned().filter(isExtra) : [],
  );
}
