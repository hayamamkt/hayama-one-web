import type { Lang } from '../i18n/langs';
import { CHARMS } from './charms';
import { KOKO, type KokoTopic, LEDGER } from './koko-lines';
import { openSealed } from './sealed';

/** 摳摳記得什麼：講過哪幾句（topic.第幾句）、講到哪裡了。存在訪客自己的瀏覽器 */
export interface KokoMemory {
  heard: readonly string[];
  /** 聊到第幾步 */
  step: number;
  truth: boolean;
}

type Say = Readonly<Record<Lang, string>>;

/** 另外放的兩份文字（見 sealed.ts） */
export interface SealedA {
  story: Say[];
  frame: [Say, Say];
}
export interface SealedB {
  id: string;
  name: Say;
  image: string;
  steps: { say: Say; away?: boolean; gift?: boolean }[];
  ask: Say;
  caught: Say[];
  askOnes: Say;
  ones: Say[];
}
const SALT = 'hayama-one/koko/v1';
export const sealedA = (): Promise<SealedA> => openSealed('koko', SALT, 'a');
export const sealedB = (): Promise<SealedB> => openSealed('koko', SALT, 'b');

/** 閒聊時會講的話，照順序 */
export const CHAT: readonly KokoTopic[] = ['enter', 'idle', 'empty', 'why', 'leave'];

const KEY = 'hayama.koko.v1';

export const kokoMemory = {
  get(): KokoMemory {
    try {
      const m = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<KokoMemory> | null;
      return {
        heard: Array.isArray(m?.heard) ? m.heard.filter((s) => typeof s === 'string') : [],
        step: Number.isInteger(m?.step) ? Math.max(0, m!.step!) : 0,
        truth: m?.truth === true,
      };
    } catch {
      return { heard: [], step: 0, truth: false };
    }
  },
  set(m: KokoMemory): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(m));
    } catch {
      // 存不了就算了，下次從頭聊
    }
  },
};

/** 這幾個話題裡下一句：沒聽過的先講，全部聽過就隨機。回傳哪一句（topic.第幾句） */
export function nextSay(
  topics: readonly KokoTopic[],
  heard: readonly string[],
  random = Math.random,
): { key: string; fresh: boolean } {
  const all = topics.flatMap((t) => KOKO[t]['zh-tw'].map((_, i) => `${t}.${i}`));
  const fresh = all.find((k) => !heard.includes(k));
  return fresh
    ? { key: fresh, fresh: true }
    : { key: all[Math.floor(random() * all.length)]!, fresh: false };
}

export function sayOf(key: string, lang: Lang): string {
  const [topic, i] = key.split('.');
  return KOKO[topic as KokoTopic]?.[lang][Number(i)] ?? '';
}

/** 問廣場的骰子怎麼算：丟過就報帳，沒丟過就推銷 */
export const ledger = (dice: number, lang: Lang): string[] =>
  dice > 0 ? LEDGER.owe[lang].map((s) => s.replace('{n}', String(dice))) : [...LEDGER.none[lang]];

/** 閒聊的話全部聽過了嗎 */
export const talkedOut = (heard: readonly string[]): boolean => !nextSay(CHAT, heard).fresh;

/** 不在 CHARMS 清單裡的 id */
export const isExtra = (id: string): boolean => !CHARMS.some((c) => c.id === id);
