import { inject } from '@angular/core';
import { CanMatchFn, ResolveFn } from '@angular/router';
import { I18n } from './i18n';
import { Lang, isLang } from './langs';

/** 第一段不是支援的語言就不比對，交給 ** 的 404 */
export const langMatch: CanMatchFn = (_route, segments) => isLang(segments[0]?.path);

/** 在任何子頁面建立之前切換語言（等那個語言的字典載好） */
export const langResolver: ResolveFn<Lang> = async (route) => {
  const lang = route.paramMap.get('lang') as Lang;
  await inject(I18n).use(lang);
  return lang;
};
