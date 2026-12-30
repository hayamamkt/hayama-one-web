import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { charmImage, charmOf } from '../../core/site/charms';
import { sealedB } from '../../core/site/koko';

/** 一個吊飾的小圖。shadow 是還沒換到的樣子：只看得到剪影，也不說名字 */
@Component({
  selector: 'app-charm-pic',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.shadow]': 'shadow()' },
  template: `@if (pic(); as p) {
    <img [src]="p.src" [alt]="shadow() ? i18n.t().ride.charms.unknown : p.name" draggable="false" />
  }`,
  styles: `
    :host {
      display: block;
      aspect-ratio: 1;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    :host(.shadow) img {
      filter: brightness(0);
      opacity: 0.22;
    }
  `,
})
export class CharmPic {
  protected readonly i18n = inject(I18n);
  readonly charm = input.required<string>();
  readonly shadow = input(false, { transform: booleanAttribute });
  protected readonly pic = signal<{ src: string; name: string } | null>(null);

  constructor() {
    effect(() => {
      const id = this.charm();
      const lang = this.i18n.lang();
      const known = charmOf(id);
      if (known) return this.pic.set({ src: charmImage(id), name: known.name[lang] });
      this.pic.set(null);
      sealedB()
        .then((b) => b.id === id && this.pic.set({ src: b.image, name: b.name[lang] }))
        .catch(() => null);
    });
  }
}
