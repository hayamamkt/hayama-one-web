import type { Dict } from '../i18n/dicts';
import { type Lang, LANG_INFO } from '../i18n/langs';
import { type CastMember, type CommentKey, isBackdrop, isView, pickLine } from './photo-score';

/**
 * 評分卡、照片書的成績單共用的字：入鏡清單每一項叫什麼、那句評語長怎樣。
 * 混搭的評語裡有 {list}，換成照片裡的東西（「史萊姆、樹和葉山的部屋」）
 */
type Ride = Dict['ride'];

/** 入鏡清單一項的名字：景點、東西、史萊姆這些，或風景；好幾個就加「×n」 */
export function castLabel(ride: Ride, m: CastMember): string {
  const name = castName(ride, m.id);
  return m.n > 1 ? `${name} ×${m.n}` : name;
}

/** 東西、風景的名字（id 是入鏡清單的） */
export function castName(ride: Ride, id: string): string {
  if (isView(id)) return ride.score.views[id];
  return (
    (ride.spots as Record<string, string>)[id] ??
    (ride.score.subjects as Record<string, string>)[id] ??
    ride.score.subjects.thing // 模型裡新加、字典還沒有名字的東西
  );
}

/** 混搭的評語最多唸幾樣（太長唸不完） */
const LIST_MAX = 4;

/** 這張照片的那句評語：同一張照片（seed）每次都一樣 */
export function commentLine(
  ride: Ride,
  lang: Lang,
  comment: CommentKey,
  cast: readonly CastMember[],
  seed: number,
): string {
  const line = pickLine(ride.score.comments[comment], seed);
  if (!line.includes('{list}')) return line;
  const names = cast
    .filter((m) => !isBackdrop(m.id) && m.id !== 'me') // 自拍的合照：唸跟誰一起，不唸自己
    .slice(0, LIST_MAX)
    .map((m) => castName(ride, m.id));
  const list = new Intl.ListFormat(LANG_INFO[lang].htmlLang, { type: 'conjunction' }).format(names);
  return line.replace('{list}', list);
}
