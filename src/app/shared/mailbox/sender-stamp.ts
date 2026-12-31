import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { charmImage, charmOf } from '../../core/site/charms';
import type { Sender } from '../../core/site/letters';

/** 寄信人叫什麼：有吊飾的用吊飾的名字 */
export function senderName(i18n: I18n, from: Sender): string {
  const { ride } = i18n.t();
  if (from === 'koko') return ride.charms.keeper;
  if (from === 'king') return ride.score.subjects.slime_king;
  return charmOf(from)!.name[i18n.lang()];
}

/** 郵票：寄信人的吊飾小圖；大噗溜王是戴王冠的噗溜，摳摳沒有吊飾，用猴子 */
@Component({
  selector: 'app-sender-stamp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (image(); as src) {
      <img [src]="src" alt="" draggable="false" />
    } @else {
      <span aria-hidden="true">🐒</span>
    }
    @if (from() === 'king') {
      <span class="crown" aria-hidden="true">👑</span>
    }
  `,
  styles: `
    /* 郵票深淺色都是白的 */
    :host {
      display: grid;
      place-items: center;
      position: relative;
      box-sizing: border-box;
      width: 62px;
      height: 70px;
      padding: 7px;
      background: #fff;
      outline: 2px dashed #cfc4ea;
      outline-offset: -4px;
      box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
      font-size: 34px;
      line-height: 1;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .crown {
      position: absolute;
      top: 5px;
      font-size: 17px;
    }
  `,
})
export class SenderStamp {
  readonly from = input.required<Sender>();
  protected readonly image = computed(() => {
    const from = this.from();
    return from === 'koko' ? null : charmImage(from === 'king' ? 'slime' : from);
  });
}
