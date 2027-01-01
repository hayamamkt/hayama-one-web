import type { Lang } from '../i18n/langs';
import { computed, Injectable, signal } from '@angular/core';
import type { Photo } from './photos';
import { HOME_ISLAND, isOpenIsland, type RideIsland } from './ride';

/**
 * 吊飾：拍到怪物，拿照片到碼頭的吊飾小舖換。每一種每人一個，照片留著不會收走。
 * 收集進度只存在訪客自己的瀏覽器（localStorage），不上傳；掛到秒數牌上的那幾個才會寫進資料庫（visitors.ts）。
 *
 * 離島的分店換的是同一套，全部收進同一本；看的是拍到誰，不管在哪座島拍的。
 * 哪座島有了自己的怪物，在 CHARMS 加上去就好：照片書的分頁、小舖、秒數牌都照這張表長出來。
 * id 會存進瀏覽器和資料庫，取了就不能改（只能用小寫英數，資料庫規則會檢查）。
 */
export interface Charm {
  readonly id: string;
  readonly island: RideIsland;
  /** 照片的入鏡清單裡出現哪些東西，就算拍到這隻 */
  readonly cast: readonly string[];
  readonly name: Readonly<Record<Lang, string>>;
}

export const CHARMS: readonly Charm[] = [
  {
    id: 'slime',
    island: 'home',
    cast: ['slime', 'slime_king'],
    name: { 'zh-tw': '噗溜', en: 'Puliu', ja: 'プリウ' },
  },
  {
    id: 'mimic',
    island: 'home',
    cast: ['mimic'],
    name: { 'zh-tw': '一趴', en: 'One Percent', ja: 'イチパー' },
  },
  {
    id: 'rock',
    island: 'home',
    cast: ['rock_monster'],
    name: { 'zh-tw': '不敢當', en: 'Not Me', ja: 'メッソウ' },
  },
  {
    id: 'treant',
    island: 'home',
    cast: ['treant'],
    name: { 'zh-tw': '木耳', en: 'Wood Ear', ja: 'キクラゲ' },
  },
  {
    id: 'dragon',
    island: 'home',
    cast: ['sigiroll_dragon', 'dragon_small', 'dragon_big', 'dragon_huge', 'dragon_lost'],
    name: { 'zh-tw': '奧古斯都', en: 'Augustus', ja: 'アウグストゥス' },
  },
  {
    id: 'crab',
    island: 'home',
    cast: ['robot'],
    name: { 'zh-tw': '1P', en: '1P', ja: '1P' },
  },
];

/** 這座島的小舖換得到哪些：有自己的怪物就換自己的，還沒有就換本島那一套 */
export function charmsOf(island: RideIsland): readonly Charm[] {
  const own = CHARMS.filter((c) => c.island === island);
  return own.length ? own : CHARMS.filter((c) => c.island === HOME_ISLAND);
}

/** 一塊牌子最多掛幾個 */
export const CHARMS_PER_PLATE = 3;

export const charmOf = (id: string): Pick<Charm, 'id' | 'name'> | undefined =>
  CHARMS.find((c) => c.id === id);

/** 吊飾的圖（tools/charms/portraits.mjs 拍的） */
export const charmImage = (id: string): string => `/art/ride/charms/${id}.webp`;

/** 這張照片拍到了哪幾隻怪物 */
export function charmsIn(photo: Pick<Photo, 'cast' | 'subject'>): Charm[] {
  const seen = new Set(photo.cast.map((m) => m.id));
  if (photo.subject) seen.add(photo.subject); // 以前的照片沒有入鏡清單，只記得主角
  return CHARMS.filter((c) => c.cast.some((id) => seen.has(id)));
}

/** 小舖裡的一種吊飾：還沒拍到（只看得到「？」卡片）、可以換了、已經換過 */
export type SampleState = 'locked' | 'ready' | 'got';

/** 一張還能換吊飾的照片；一張照片拍到兩隻，兩種都能換 */
export interface Offer {
  readonly photo: Photo;
  readonly charm: Charm;
}

const KEY = 'hayama.charms.v1';

@Injectable({ providedIn: 'root' })
export class CharmCase {
  /** 換到了哪幾個，照換到的順序 */
  readonly owned = signal<readonly string[]>(read());
  /** 本島這一批集滿了沒 */
  readonly complete = computed(() => this.count(HOME_ISLAND) === this.total(HOME_ISLAND));

  has(id: string): boolean {
    return this.owned().includes(id);
  }

  count(island: RideIsland): number {
    return charmsOf(island).filter((c) => this.has(c.id)).length;
  }

  total(island: RideIsland): number {
    return charmsOf(island).length;
  }

  /** 這張照片還能換哪幾個 */
  tradable(photo: Pick<Photo, 'cast' | 'subject'>): Charm[] {
    return charmsIn(photo).filter((c) => !this.has(c.id));
  }

  /** 這座島的小舖還能換什麼，新的照片在前面；看的是拍到誰，不管在哪座島拍的 */
  offers(photos: Iterable<Photo>, island: RideIsland): Offer[] {
    return [...photos]
      .filter((p) => isOpenIsland(p.island))
      .flatMap((photo) => this.tradable(photo).map((charm) => ({ photo, charm })))
      .filter(({ charm }) => charmsOf(island).includes(charm))
      .sort((a, b) => b.photo.taken - a.photo.taken);
  }

  /** 這座島每種吊飾現在的狀態 */
  states(photos: Iterable<Photo>, island: RideIsland): Record<string, SampleState> {
    const ready = new Set(this.offers(photos, island).map((o) => o.charm.id));
    return Object.fromEntries(
      charmsOf(island).map(({ id }) => [
        id,
        this.has(id) ? 'got' : ready.has(id) ? 'ready' : 'locked',
      ]),
    );
  }

  /** 收下一個吊飾；已經有了就不算 */
  collect(id: string): boolean {
    if (this.has(id)) return false;
    // 別的分頁可能剛換過，先跟瀏覽器裡的合在一起
    this.owned.set([...new Set([...read(), ...this.owned(), id])]);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.owned()));
    } catch {
      // 存不了就算了，這次頁面上還是有
    }
    return true;
  }
}

function read(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}
