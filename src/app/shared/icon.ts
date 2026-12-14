import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** 圓鈕上的黑白小圖示，一律用 currentColor 畫，深色、淺色主題自動跟著按鈕的字色走 */
export type IconName =
  | 'book'
  | 'megaphone'
  | 'note'
  | 'contrast'
  | 'sound-on'
  | 'sound-off'
  | 'shirt'
  | 'menu'
  | 'close'
  | 'prev'
  | 'next';

/**
 * 黑白線條圖示（24×24 的格子、2px 線寬、圓角收尾），大小跟著 font-size 走（1em）。
 * 取代原本的 emoji 和文字符號：emoji 自帶顏色不聽主題的話，文字符號（☰、♪）各字型的基線不同，放進圓鈕常常偏一邊。
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @switch (name()) {
        @case ('book') {
          <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
          <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
          <path d="M9 7.5h6" />
        }
        @case ('megaphone') {
          <path d="M4 10v4a1 1 0 0 0 1 1h2l7 4V5L7 9H5a1 1 0 0 0-1 1z" />
          <path d="M7 15l1.5 4.5" />
          <path d="M18 9.5a3.5 3.5 0 0 1 0 5" />
        }
        @case ('note') {
          <path d="M10 17.5V4l7 2.5v3L10 7" />
          <circle cx="7" cy="17.5" r="3" fill="currentColor" />
        }
        @case ('contrast') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
        }
        @case ('sound-on') {
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />
        }
        @case ('sound-off') {
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        }
        @case ('shirt') {
          <path d="M9 3.5 3.5 6.5l2 4 2.5-1V20.5h8V9.5l2.5 1 2-4L15 3.5a3 3 0 0 1-6 0z" />
        }
        @case ('menu') {
          <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />
        }
        @case ('close') {
          <path d="M6 6l12 12M18 6 6 18" />
        }
        @case ('prev') {
          <path d="M14.5 6 8.5 12l6 6" />
        }
        @case ('next') {
          <path d="M9.5 6l6 6-6 6" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: 1em;
      height: 1em;
      line-height: 0;
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
}
