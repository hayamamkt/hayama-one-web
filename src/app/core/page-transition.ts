import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject, provideAppInitializer } from '@angular/core';
import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

/**
 * 換頁的過場動畫（View Transitions API）：新頁面從剛剛點的地方畫圓展開，舊頁面往後退、變暗。
 * 樣式在 styles.css 的 ::view-transition-*；不支援的瀏覽器就直接換頁。
 */

/** 記住最後一次點在哪裡，圓就從那裡展開（用鍵盤換頁時從畫面中間） */
export const providePageTransitionOrigin = () =>
  provideAppInitializer(() => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const root = inject(DOCUMENT).documentElement;
    const remember = (x: string, y: string) => {
      root.style.setProperty('--vt-x', x);
      root.style.setProperty('--vt-y', y);
    };
    addEventListener('pointerdown', (e) => remember(`${e.clientX}px`, `${e.clientY}px`), {
      capture: true,
      passive: true,
    });
    addEventListener('keydown', () => remember('50%', '50%'), { capture: true, passive: true });
  });

/** 只換語言（同一頁）、或使用者不要動畫時，跳過過場 */
export function onViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const a = leaf(from);
  const b = leaf(to);
  const samePage = a.routeConfig === b.routeConfig && a.params['slug'] === b.params['slug'];
  if (reduced || samePage) transition.skipTransition();
}

const leaf = (r: ActivatedRouteSnapshot): ActivatedRouteSnapshot =>
  r.firstChild ? leaf(r.firstChild) : r;
