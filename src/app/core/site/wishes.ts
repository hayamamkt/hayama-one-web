import type { Lang } from '../i18n/langs';

/**
 * 骰子廣場的許願籤。這裡只有「願望」的名字：20 種願望，每種 6 張籤，照 D20 的點數分六段（BANDS），共 120 張。
 * 籤文本身不放在這裡，也不放在 repo 的任何地方：編碼成一張一個檔案（public/wishes/<雜湊>.bin），
 * 抽到哪張才下載哪張、在瀏覽器解開（loadFortune）。原文只留在 Claude Doc，編碼用 scripts/build-wishes.mjs。
 * 這是遮住不讓人一眼看到，不是加密保護：會自己解碼的人，就當他抽到隱藏籤。
 */
export type WishGroup = 'make' | 'life' | 'people' | 'wild';

export const WISH_GROUPS: readonly WishGroup[] = ['make', 'life', 'people', 'wild'];

export const GROUP_NAMES: Record<WishGroup, Record<Lang, string>> = {
  make: { 'zh-tw': '做東西', en: 'Making things', ja: 'つくる' },
  life: { 'zh-tw': '過日子', en: 'Everyday life', ja: 'くらし' },
  people: { 'zh-tw': '跟人', en: 'People', ja: 'ひと' },
  wild: { 'zh-tw': '亂許', en: 'Wild wishes', ja: 'なんでもあり' },
};

/** 點數分六段，每段對一張籤：[最小, 最大] */
export const BANDS: readonly (readonly [number, number])[] = [
  [1, 1],
  [2, 6],
  [7, 11],
  [12, 16],
  [17, 19],
  [20, 20],
];

/** 這個點數是第幾段（0～5） */
export function bandOf(roll: number): number {
  return BANDS.findIndex(([lo, hi]) => roll >= lo && roll <= hi);
}

export interface Wish {
  /** 不會重複的短名，籤簿記的就是這個 */
  readonly id: string;
  readonly group: WishGroup;
  readonly name: Readonly<Record<Lang, string>>;
}

export const WISHES: readonly Wish[] = [
  {
    id: 'inspiration',
    group: 'make',
    name: { 'zh-tw': '靈感', en: 'Inspiration', ja: 'ひらめき' },
  },
  {
    id: 'ai-first-try',
    group: 'make',
    name: { 'zh-tw': 'AI 一次就寫對', en: 'AI gets it right the first time', ja: 'AIが一発で正解' },
  },
  {
    id: 'on-time',
    group: 'make',
    name: { 'zh-tw': '準時做完', en: 'Finish on time', ja: '締め切りに間に合う' },
  },
  {
    id: 'work-seen',
    group: 'make',
    name: { 'zh-tw': '作品被看見', en: 'My work gets seen', ja: '作品を見てもらえる' },
  },
  {
    id: 'spark',
    group: 'make',
    name: { 'zh-tw': '找回熱情', en: 'Get the spark back', ja: '情熱を取り戻す' },
  },
  { id: 'luck', group: 'life', name: { 'zh-tw': '好運', en: 'Good luck', ja: '幸運' } },
  { id: 'sleep', group: 'life', name: { 'zh-tw': '睡飽', en: 'Sleep well', ja: 'ぐっすり眠る' } },
  {
    id: 'wallet',
    group: 'life',
    name: { 'zh-tw': '錢包變厚', en: 'A fatter wallet', ja: '財布がふくらむ' },
  },
  {
    id: 'tasty',
    group: 'life',
    name: { 'zh-tw': '吃到好吃的', en: 'Eat something delicious', ja: 'おいしいものを食べる' },
  },
  { id: 'traffic', group: 'life', name: { 'zh-tw': '不塞車', en: 'No traffic', ja: '渋滞しない' } },
  {
    id: 'friend',
    group: 'people',
    name: { 'zh-tw': '遇到好朋友', en: 'Meet a good friend', ja: 'いい友だちに出会う' },
  },
  {
    id: 'missed',
    group: 'people',
    name: { 'zh-tw': '有人想我', en: 'Someone misses me', ja: '誰かが私を思っている' },
  },
  {
    id: 'make-up',
    group: 'people',
    name: { 'zh-tw': '跟他和好', en: 'Make up with them', ja: '仲直りする' },
  },
  {
    id: 'pet',
    group: 'people',
    name: { 'zh-tw': '毛小孩健康', en: 'A healthy pet', ja: 'うちの子が元気' },
  },
  {
    id: 'family',
    group: 'people',
    name: { 'zh-tw': '家人平安', en: 'Family safe and sound', ja: '家族が無事' },
  },
  { id: 'secret', group: 'wild', name: { 'zh-tw': '祕密', en: 'A secret', ja: 'ひみつ' } },
  {
    id: 'no-rain',
    group: 'wild',
    name: { 'zh-tw': '別淋到雨', en: 'Don’t get rained on', ja: '雨にぬれない' },
  },
  {
    id: 'gacha',
    group: 'wild',
    name: { 'zh-tw': '抽卡出金', en: 'A golden pull', ja: 'ガチャで金が出る' },
  },
  {
    id: 'slime',
    group: 'wild',
    name: { 'zh-tw': '變成史萊姆', en: 'Become a slime', ja: 'スライムになる' },
  },
  { id: 'peace', group: 'wild', name: { 'zh-tw': '世界和平', en: 'World peace', ja: '世界平和' } },
];

/** 編碼用的鹽（scripts/build-wishes.mjs 用同一個字串） */
const SALT = 'hayama-one/dice-plaza/v1';

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** 這張籤的檔名（雜湊，看不出是哪個願望、幾點） */
export async function fortuneFile(wishId: string, band: number): Promise<string> {
  return `/wishes/${hex(await sha256(`${SALT}|name|${wishId}|${band}`)).slice(0, 24)}.bin`;
}

/** 下載這張籤、解開；三種語言的籤文都在裡面 */
export async function loadFortune(wishId: string, band: number): Promise<Record<Lang, string>> {
  const res = await fetch(await fortuneFile(wishId, band));
  if (!res.ok) throw new Error(`籤載入失敗 ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const key = await crypto.subtle.importKey(
    'raw',
    (await sha256(`${SALT}|key|${wishId}|${band}`)) as BufferSource,
    'AES-GCM',
    false,
    ['decrypt'],
  );
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12) },
    key,
    bytes.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(plain)) as Record<Lang, string>;
}
