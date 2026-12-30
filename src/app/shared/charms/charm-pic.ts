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

/** 一個吊飾的小圖。secret 是還沒換到的樣子：只有一張「？」卡片，看不出是誰，圖也不下載 */
@Component({
  selector: 'app-charm-pic',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (secret()) {
      <svg viewBox="0 0 100 100" role="img" [attr.aria-label]="i18n.t().ride.charms.unknown">
        <rect x="15" y="4" width="70" height="92" rx="5" fill="#fff6e4" />
        <rect x="20" y="9" width="60" height="82" fill="none" stroke="#7b4dff" stroke-width="3" />
        <text x="50" y="71">?</text>
      </svg>
    } @else if (pic(); as p) {
      <img [src]="p.src" [alt]="p.name" draggable="false" />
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
    /* 跟小舖屋簷下掛的那張一樣（three/secret-card.ts），深淺色都一樣 */
    svg {
      display: block;
      width: 100%;
      filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.2));
    }
    text {
      fill: #7b4dff;
      font:
        900 60px system-ui,
        sans-serif;
      text-anchor: middle;
    }
  `,
})
export class CharmPic {
  protected readonly i18n = inject(I18n);
  readonly charm = input.required<string>();
  readonly secret = input(false, { transform: booleanAttribute });
  protected readonly pic = signal<{ src: string; name: string } | null>(null);

  constructor() {
    effect(() => {
      if (this.secret()) return this.pic.set(null);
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
