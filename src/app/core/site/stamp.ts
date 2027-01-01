import { isGolden, type Note } from './photo-score';

/** 照片上蓋的「稀有」印章：史萊姆大量發生時拍到史萊姆、拍到獨角仙、拍到夕陽、拍到日出 */
export type Stamp = 'slimeRush' | 'beetle' | 'sunset' | 'sunrise';

/** 這張照片蓋哪一種（一張只蓋一個），沒有就是 null */
export function stampOf(notes: readonly Note[]): Stamp | null {
  if (notes.some((n) => n.key === 'rush')) return 'slimeRush';
  if (notes.some((n) => n.key === 'beetle')) return 'beetle';
  return notes.map((n) => n.key).find(isGolden) ?? null;
}
