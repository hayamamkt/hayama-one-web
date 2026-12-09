import { zhTW } from './dict.zh-tw';
import { en } from './dict.en';
import { ja } from './dict.ja';
import type { Lang } from './langs';

/** 把 as const 的字面值放寬成 string，結構保持一樣 */
type Widen<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly Widen<U>[]
    : { readonly [K in keyof T]: Widen<T[K]> };

export type Dict = Widen<typeof zhTW>;

export const DICTS: Record<Lang, Dict> = { 'zh-tw': zhTW, en, ja };
