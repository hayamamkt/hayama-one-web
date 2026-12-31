import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { CharmCase } from './charms';
import { isFineInitials } from './initials';
import { type Outfit, outfitMemory } from './outfit';
import { bestRuns, HOME_ISLAND } from './ride';
import { decodeOutfit, encodeOutfit, type Fields, text, Visitors } from './visitors';
import { today } from './wish-store';

/**
 * 島民證：平常是觀光客，什麼都能玩、不用登入。收集到第 3 個吊飾，摳摳會問一次要不要辦。
 *
 * - 領證不用登入：3 個字元、第一次上島的日期、大頭照，背面用吊飾蓋章。這時只有這台裝置認得
 * - 綁 Google 帳號（按了才會連到 Google）：字元、日期、穿搭和吊飾存進資料庫，換手機登入就回來；照片留在原本的裝置
 * - 存檔放在 Firestore 的 residents/{訪客}，只有本人讀得到，格式見 tools/firestore/firestore.rules
 */

/** 島民證開放辦理了沒。還沒的話整個看不到，網址加 ?resident 可以先試 */
export const RESIDENT_OPEN: boolean = false;
export const RESIDENT_PARAM = 'resident';
export const residentOpen = (tryOut: boolean): boolean => RESIDENT_OPEN || tryOut;

/** 換到幾個吊飾，摳摳會問要不要辦 */
export const CHARMS_TO_ASK = 3;

/** 存進資料庫的那一份 */
export interface Resident {
  initials: string;
  /** 第一次上島的日期 YYYY-MM-DD */
  since: string;
  charms: readonly string[];
  /** 穿搭的號碼（encodeOutfit） */
  outfit: string;
}

interface Card {
  initials: string;
  /** 綁了 Google 帳號 */
  linked: boolean;
}

const CARD_KEY = 'hayama.resident.v1';
const SINCE_KEY = 'hayama.visitor.since';
const ASKED_KEY = 'hayama.resident.asked';
/** 改了之後等幾毫秒才存：一次換好幾件衣服只存一次，也不會撞到規則的 3 秒 */
const SAVE_AFTER = 4000;

@Injectable({ providedIn: 'root' })
export class Residents {
  private readonly visitors = inject(Visitors);
  private readonly box = inject(CharmCase);

  readonly card = signal<Card | null>(readCard());
  readonly linked = computed(() => !!this.card()?.linked);
  /** 第一次上島的日期 */
  readonly since = signal(readSince() ?? today());
  /** 證件上的 3 個字元：掛過秒數牌就跟牌子一樣 */
  readonly initials = computed(
    () => this.visitors.mine()[HOME_ISLAND]?.initials ?? this.card()?.initials ?? null,
  );
  /** 掛過秒數牌：字元跟著牌子走，在秒數牌那邊改 */
  readonly plated = computed(() => !!this.visitors.mine()[HOME_ISLAND]);
  private readonly outfit = signal<Outfit>(outfitMemory.get());
  private readonly asked = signal(read(ASKED_KEY) === true);
  /** 摳摳該問了：夠熟了、還沒辦、也還沒問過 */
  readonly shouldAsk = computed(
    () => !this.card() && !this.asked() && this.box.owned().length >= CHARMS_TO_ASK,
  );

  /** 資料庫裡現在是什麼樣子；null 是還沒對過，先不存 */
  private readonly saved = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      const mine = this.mine();
      const saved = this.saved();
      if (!mine || saved === null || saved === JSON.stringify(mine)) return;
      const timer = setTimeout(() => void this.save(mine), SAVE_AFTER);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /**
   * 上島了：記下第一次來的日期（還沒開放辦理時也先記，之後證件上才對得起來）。
   * oldest 是照片書裡最早那張的時間，開始記日期之前就來過的人用它補
   */
  arrive(oldest: number | null): void {
    const day = oldest === null ? today() : today(new Date(oldest));
    this.setSince(earlier(this.since(), day));
  }

  /** 這一身穿搭（換了就告訴這裡） */
  wear(outfit: Outfit): void {
    this.outfit.set(outfit);
  }

  /** 摳摳問過了，辦不辦都不再問 */
  askedOnce(): void {
    this.asked.set(true);
    write(ASKED_KEY, true);
  }

  /** 領證 */
  issue(initials: string): void {
    this.setCard({ initials, linked: this.linked() });
  }

  /** 綁過 Google 的：跟資料庫對一次，兩邊的吊飾合在一起。在別台裝置註銷了，這張就變回沒綁的 */
  async refresh(): Promise<void> {
    if (!this.linked() || this.saved() !== null) return;
    try {
      const cloud = parseResident(await this.visitors.readResident());
      if (cloud) return this.take(cloud);
      this.visitors.signOut();
      this.setCard({ initials: this.card()!.initials, linked: false });
    } catch (err) {
      console.warn('島民證對不起來，先用這台裝置的', err);
    }
  }

  /**
   * 用 Google 登入：第一次就把這張證綁上去，以前綁過就把存檔拿回來。
   * 回傳是不是找回來的
   */
  async signIn(credential: string, initials: string): Promise<boolean> {
    await this.visitors.signInWithGoogle(credential);
    const cloud = parseResident(await this.visitors.readResident());
    this.setCard({ initials: cloud?.initials ?? initials, linked: true });
    const outfit = cloud && decodeOutfit(cloud.outfit);
    if (outfit) {
      outfitMemory.set(outfit);
      this.outfit.set(outfit);
    }
    const plate = this.visitors.mine()[HOME_ISLAND];
    if (plate) bestRuns.offer(HOME_ISLAND, plate.seconds);
    this.take(cloud);
    if (!cloud) await this.save(untracked(this.mine)!);
    return !!cloud;
  }

  /** 註銷前再登入一次：是不是同一個 Google 帳號 */
  confirm(credential: string): Promise<boolean> {
    return this.visitors.confirmGoogle(credential);
  }

  /** 在這台裝置登出：存檔和碼頭的牌子都還在，下次登入就回來 */
  signOut(): void {
    this.visitors.signOut();
    this.forget();
  }

  /** 註銷：綁過的要剛登入完才能叫，雲端的東西會全部刪掉 */
  async cancel(): Promise<void> {
    this.saved.set(null); // 刪到一半不要又存回去
    if (this.linked()) await this.visitors.erase();
    this.forget();
  }

  /** 現在該存進資料庫的內容；沒綁就是 null */
  private readonly mine = computed((): Resident | null => {
    const initials = this.initials();
    if (!this.linked() || !initials) return null;
    return {
      initials,
      since: this.since(),
      charms: [...this.box.owned()].sort(),
      outfit: encodeOutfit(this.outfit()),
    };
  });

  /** 收下資料庫的存檔：吊飾合在一起，日期留早的 */
  private take(cloud: Resident | null): void {
    if (cloud) {
      for (const id of cloud.charms) this.box.collect(id);
      this.setSince(earlier(this.since(), cloud.since));
    }
    this.saved.set(cloud ? JSON.stringify({ ...cloud, charms: [...cloud.charms].sort() }) : '');
  }

  private async save(r: Resident): Promise<void> {
    try {
      await this.visitors.saveResident(residentFields(r));
      if (this.linked()) this.saved.set(JSON.stringify(r));
    } catch (err) {
      // 下次改東西、下次上島會再試
      console.warn('島民證存不了', err);
    }
  }

  private forget(): void {
    this.saved.set(null);
    this.setCard(null);
  }

  private setCard(card: Card | null): void {
    this.card.set(card);
    write(CARD_KEY, card);
  }

  private setSince(day: string): void {
    this.since.set(day);
    write(SINCE_KEY, day);
  }
}

/** 島民證 → 資料庫的一筆 */
export function residentFields(r: Resident): Fields {
  return {
    initials: { stringValue: r.initials },
    since: { stringValue: r.since },
    charms: { arrayValue: { values: r.charms.map((c) => ({ stringValue: c })) } },
    outfit: { stringValue: r.outfit },
  };
}

/** 資料庫的一筆 → 島民證；格式怪怪的就當沒有 */
export function parseResident(f: Fields | null): Resident | null {
  if (!f) return null;
  const [initials, since] = [text(f['initials']), text(f['since'])];
  if (!isFineInitials(initials) || !isDay(since)) return null;
  const charms = f['charms'] && 'arrayValue' in f['charms'] ? f['charms'].arrayValue.values : [];
  return {
    initials,
    since,
    charms: (charms ?? []).map(text).filter(Boolean),
    outfit: text(f['outfit']),
  };
}

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const earlier = (a: string, b: string): string => (a < b ? a : b);

function readCard(): Card | null {
  const c = read(CARD_KEY) as Partial<Card> | null;
  return c && isFineInitials(c.initials) ? { initials: c.initials, linked: !!c.linked } : null;
}

function readSince(): string | null {
  const day = read(SINCE_KEY);
  return isDay(day) ? day : null;
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存不了就算了：這次頁面上還是有
  }
}
