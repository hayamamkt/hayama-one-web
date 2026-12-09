import { ChangeDetectionStrategy, Component } from '@angular/core';

/** 首頁的島嶼插畫（範本由 tools/art/build.py 產生）。顏色來自父層的 CSS 變數。 */
@Component({
  selector: 'app-island-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './island-art.html',
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .c-sea {
      fill: var(--sea);
      transition: fill 0.6s;
    }
    .c-seaBand {
      fill: var(--sea-band);
      transition: fill 0.6s;
    }
    .c-grass {
      fill: var(--grass);
      transition: fill 0.6s;
    }
    .c-grass2 {
      fill: var(--grass-2);
      transition: fill 0.6s;
    }
    .c-win {
      fill: var(--window);
      transition: fill 0.6s;
    }
    .c-shade {
      fill: #0b1230;
      opacity: var(--shade);
      transition: opacity 0.6s;
      pointer-events: none;
    }
  `,
})
export class IslandArt {}
