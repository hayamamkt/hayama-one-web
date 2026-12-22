import { zhTW } from './dict.zh-tw';
import type { Lang } from './langs';

/** 把 as const 的字面值放寬成 string，結構保持一樣 */
type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly Widen<U>[]
    : { readonly [K in keyof T]: Widen<T[K]> };

export type Dict = Widen<typeof zhTW>;

/**
 * 字典怎麼拿：中文是預設語言，也是 Dict 型別的來源，直接打包進主程式；
 * 英文、日文各自拆成一小包，用到那個語言時才下載（三份一起帶，首頁要多載六十幾 kB）
 */
export const DICT_LOADERS: Record<Lang, () => Promise<Dict>> = {
  'zh-tw': () => Promise.resolve(zhTW),
  en: () => import('./dict.en').then((m) => m.en),
  ja: () => import('./dict.ja').then((m) => m.ja),
};

/** 一開始就有的字典（還沒載到別的語言之前，就先用它） */
export const DEFAULT_DICT: Dict = zhTW;
