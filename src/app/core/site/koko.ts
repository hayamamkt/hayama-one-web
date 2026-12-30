import type { Lang } from '../i18n/langs';
import type { CharmSpec } from '../../pages/ride/three/charm-models';
import { CHARMS } from './charms';
import { GOT, KOKO, type KokoTopic } from './koko-lines';
import { openSealed } from './sealed';

/** 摳摳記得什麼：講過哪幾句（話題.第幾句，最近講的在最後面）、講到哪裡了。存在訪客自己的瀏覽器 */
export interface KokoMemory {
  heard: readonly string[];
  /** 聊到第幾步 */
  step: number;
  truth: boolean;
}

type Say = Readonly<Record<Lang, string>>;

/** 另外放的幾份（見 sealed.ts） */
export interface SealedA {
  story: Say[];
  /** 聽過 story 之後再問 */
  after: Say[];
  /** 聽過 story 之前、之後 */
  frame: [Say[], Say[]];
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
export const sealedC = (): Promise<CharmSpec> => openSealed('koko', SALT, 'c');
export const sealedB = (): Promise<SealedB> => openSealed('koko', SALT, 'b');

/** 換到的吊飾，每一種有自己的話題 */
export type Topic = KokoTopic | `got_${string}`;
/** 閒聊時會講的話，照順序 */
export const CHAT: readonly Topic[] = ['enter', 'idle', 'empty', 'why', 'leave'];
/** 每個話題的前幾句是基本的；基本的都聽過就算聊完了（後來加的台詞不算，不用聊到天荒地老） */
const BASIC: Partial<Record<Topic, number>> = { enter: 4, idle: 3, empty: 3, why: 4, leave: 3 };
const basics = CHAT.flatMap((t) => keysOf(t).slice(0, BASIC[t]));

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

function linesOf(topic: Topic): Readonly<Record<Lang, readonly string[]>> | undefined {
  return topic.startsWith('got_') ? GOT[topic.slice(4)] : KOKO[topic as KokoTopic];
}

function keysOf(topic: Topic): string[] {
  return (linesOf(topic)?.['zh-tw'] ?? []).map((_, i) => `${topic}.${i}`);
}

/** 挑下一句：沒聽過的先講；都聽過了，就從最久沒講的那一半裡挑，所以不會連講兩次一樣的 */
export function pickNext(
  keys: readonly string[],
  heard: readonly string[],
  random = Math.random,
): string {
  const fresh = keys.find((k) => !heard.includes(k));
  if (fresh) return fresh;
  const stale = [...keys].sort((a, b) => heard.indexOf(a) - heard.indexOf(b));
  return stale[Math.floor(random() * Math.ceil(stale.length / 2))]!;
}

export const nextSay = (
  topics: readonly Topic[],
  heard: readonly string[],
  random = Math.random,
): string => pickNext(topics.flatMap(keysOf), heard, random);

/** 記下剛講的這一句：排到最後面 */
export const hear = (heard: readonly string[], key: string): string[] => [
  ...heard.filter((k) => k !== key),
  key,
];

export function sayOf(key: string, lang: Lang): string {
  const [topic, i] = key.split('.');
  return linesOf(topic as Topic)?.[lang][Number(i)] ?? '';
}

/** 現在幾點（訪客的時鐘），講哪一段時間的話 */
export function clockTopic(time: Date): Topic {
  const h = time.getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'noon';
  return h >= 17 && h < 21 ? 'evening' : 'late';
}

/** 進門打招呼：第一次來講歡迎光臨，之後 usual（沒有照片可以換就是 empty）跟這段時間的話輪流 */
export function greeting(
  heard: readonly string[],
  time: Date,
  usual: 'enter' | 'empty' = 'enter',
): Topic {
  if (!heard.length) return 'enter';
  const now = clockTopic(time);
  const last = [...heard]
    .reverse()
    .find((k) => k.startsWith(`${usual}.`) || k.startsWith(`${now}.`));
  return last?.startsWith(now) ? usual : now;
}

/** 基本的閒聊都聽過了嗎 */
export const talkedOut = (heard: readonly string[]): boolean =>
  basics.every((k) => heard.includes(k));

/** 點摳摳聊天：先把基本的聊完，每三句穿插一句後來加的；全部聊完就什麼都聊 */
export function chat(
  heard: readonly string[],
  taps: number,
  time: Date,
  random = Math.random,
): string {
  const extra = [...keysOf(clockTopic(time)), ...CHAT.flatMap(keysOf)].filter(
    (k) => !basics.includes(k),
  );
  if (talkedOut(heard)) return pickNext([...extra, ...basics], heard, random);
  return pickNext(taps % 3 === 0 ? extra : basics, heard, random);
}

/** 不在 CHARMS 清單裡的 id */
export const isExtra = (id: string): boolean => !CHARMS.some((c) => c.id === id);
