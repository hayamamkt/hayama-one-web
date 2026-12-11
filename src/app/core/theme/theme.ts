import { Injectable, signal } from '@angular/core';

/** 記住訪客選的主題（跟 src/index.html 開頭那段小程式用同一個 key） */
export const THEME_KEY = 'hayama.theme';
export type ThemeName = 'light' | 'dark';

/**
 * 全站的淺色／深色主題：設在 <html data-theme>，顏色在 styles.css 的變數。
 *
 * - 第一次來（沒選過）跟著系統，系統切換時也跟著變
 * - 自己按過就記在瀏覽器，之後不再跟系統
 * - 一開始的主題由 index.html 開頭的小程式在畫面畫出來之前就設好，深色才不會先閃一下白的；
 *   這裡只是接手
 *
 * 跟首頁島上的「白天／夜晚」各管各的：那個只換 3D 場景的時間。
 */
@Injectable({ providedIn: 'root' })
export class Theme {
  readonly dark = signal(false);

  constructor() {
    if (typeof document === 'undefined') return; // 預渲染時沒有瀏覽器
    this.dark.set(document.documentElement.dataset['theme'] === 'dark');
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      if (!stored()) this.apply(e.matches ? 'dark' : 'light');
    });
  }

  toggle(): void {
    const next: ThemeName = this.dark() ? 'light' : 'dark';
    this.apply(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // 存不了就算了，這次瀏覽還是換得過去
    }
  }

  private apply(theme: ThemeName): void {
    document.documentElement.dataset['theme'] = theme;
    this.dark.set(theme === 'dark');
  }
}

function stored(): ThemeName | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}
