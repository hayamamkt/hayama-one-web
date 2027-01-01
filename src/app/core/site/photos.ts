import type { Stamp } from './stamp';
import { computed, Injectable, signal } from '@angular/core';
import type { CastMember, CommentKey, Note } from './photo-score';
import { isOpenIsland, isRideIsland, type RideIsland } from './ride';
import { type Sight, sightsOf } from './sights';

/**
 * 訪客的照片書：騎腳踏車拍的照片，存在訪客自己的瀏覽器（IndexedDB，照片放 localStorage 太大），
 * 不會上傳到任何地方。
 *
 * 一張照片拍下來先放在「底片匣」（book 是 null），連同當下的分數和評語。
 * 想留的貼進那座島的照片書（paste），每張可以調裁切的形狀、放大縮小、移動、旋轉；拍壞的丟掉（discard）。
 * 一座島一本書，一開始都是空白的。一頁兩張，頁數看那座島拍得到幾種（bookPages），滿了就要先拿掉一張才能再貼（不然大家會一直塞）。
 *
 * 以前的明信片（資料庫第 1 版）在打開第 2 版時搬過來，直接貼在書裡，沒有分數。
 */
export interface Photo {
  id: string;
  island: RideIsland;
  /** 拍的時間（毫秒），也拿來挑評語 */
  taken: number;
  image: Blob;
  /** 給 <img> 用的網址（URL.createObjectURL） */
  url: string;
  /** 分數（0～100）；以前的明信片沒有 */
  score: number | null;
  notes: Note[];
  comment: CommentKey | null;
  /** 主角：景點的 id、slime、mimic；什麼都沒拍到是 null */
  subject: string | null;
  /** 入鏡清單（照片裡認得出來的東西和風景）；以前存的照片沒有，是空的 */
  cast: CastMember[];
  /** 蓋在照片上的印章（稀有的事：史萊姆大量發生、夕陽、日出）；沒有是 null，以前存的照片也沒有這一欄 */
  stamp: Stamp | null;
  /** 照片本身是橫的（3:2）還是直的（2:3）；以前存的照片都是橫的 */
  shape: Shape;
  /** 貼在書裡的樣子；還在底片匣是 null */
  book: Print | null;
}

/** 拍下來的照片是橫的還是直的 */
export type Shape = 'wide' | 'tall';

/** 照片裁成什麼形狀 */
export const FRAMES = ['wide', 'square', 'tall'] as const;
export type Frame = (typeof FRAMES)[number];

/**
 * 貼在書裡的一張：order 是第幾張（越小越前面）；frame 是裁切的形狀；
 * zoom 放大幾倍（1～3），x、y 是放大後往哪邊挪（-1～1，0 是正中間）；rotate 是整張歪幾度
 */
export interface Print {
  order: number;
  frame: Frame;
  zoom: number;
  x: number;
  y: number;
  rotate: number;
}

export const ZOOM_MAX = 3;

/** 照片書一頁幾張 */
export const PER_PAGE = 2;
/** 一本最少幾頁；頁數不夠時一次加幾頁 */
const MIN_PAGES = 20;
const PAGE_STEP = 10;

/** 這座島的照片書幾頁：拍得到的每一種都貼得下一張，島上多了新東西，書自己會變厚 */
export const bookPages = (island: RideIsland): number =>
  Math.max(MIN_PAGES, Math.ceil(sightsOf(island).length / PER_PAGE / PAGE_STEP) * PAGE_STEP);
/** 這座島的照片書最多貼幾張 */
export const bookSize = (island: RideIsland): number => bookPages(island) * PER_PAGE;

/** 剛貼上去的樣子：跟拍到的一樣（直的照片用直的框），稍微歪一點點，比較像手貼的 */
export const freshPrint = (order: number, seed: number, shape: Shape = 'wide'): Print => ({
  order,
  frame: shape,
  zoom: 1,
  x: 0,
  y: 0,
  rotate: [-3, 2, -1, 3, -2][Math.abs(seed) % 5],
});

/** 把亂七八糟的數字收回合理的範圍（資料庫讀出來、編輯時都用） */
export function tidyPrint(p: Print): Print {
  const clamp = (n: number, lo: number, hi: number) =>
    Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
  return {
    order: Number.isFinite(p.order) ? p.order : 0,
    frame: (FRAMES as readonly string[]).includes(p.frame) ? p.frame : 'wide',
    zoom: clamp(p.zoom, 1, ZOOM_MAX),
    x: clamp(p.x, -1, 1),
    y: clamp(p.y, -1, 1),
    rotate: clamp(((((p.rotate + 180) % 360) + 360) % 360) - 180, -180, 180),
  };
}

type Stored = Omit<Photo, 'url'>;

const DB = 'hayama-ride';
const STORE = 'photos';
const OLD_STORE = 'postcards';
const VISITED_KEY = 'hayama.ride.visited';
const FOUND_KEY = 'hayama.ride.found';

@Injectable({ providedIn: 'root' })
export class Photos {
  /** id → 照片；還沒讀完（或伺服器端）是空的 */
  readonly all = signal<ReadonlyMap<string, Photo>>(new Map());
  /** 去過的島（照片書的封面不再是問號） */
  readonly visited = signal<ReadonlySet<RideIsland>>(new Set());
  /** 每座島拍到過哪些東西（照片丟掉也還算拍到過） */
  readonly found = signal<Partial<Record<RideIsland, Sight[]>>>({});
  /** 貼在書裡的照片有幾張（還沒開放的島先不算） */
  readonly pasted = computed(
    () => [...this.all().values()].filter((p) => p.book && isOpenIsland(p.island)).length,
  );

  private db: Promise<IDBDatabase | null> | null = null;
  private loading: Promise<void> | null = null;

  /** 第一次要用時才打開資料庫、讀出全部（只在瀏覽器裡呼叫） */
  load(): Promise<void> {
    return (this.loading ??= this.read());
  }

  /** 這座島書裡的照片，照順序排 */
  book(island: RideIsland): Photo[] {
    return [...this.all().values()]
      .filter((p) => p.island === island && p.book)
      .sort((a, b) => a.book!.order - b.book!.order);
  }

  /** 這座島的書貼滿了沒 */
  full(island: RideIsland): boolean {
    return this.book(island).length >= bookSize(island);
  }

  /** 這座島底片匣裡的照片，新的在前面 */
  roll(island: RideIsland): Photo[] {
    return [...this.all().values()]
      .filter((p) => p.island === island && !p.book)
      .sort((a, b) => b.taken - a.taken);
  }

  /** 剛拍的照片放進底片匣 */
  async add(photo: Omit<Photo, 'id' | 'url' | 'book'>): Promise<Photo> {
    const stored: Stored = { ...photo, id: `${photo.island}/${photo.taken}`, book: null };
    const full = { ...stored, url: URL.createObjectURL(photo.image) };
    this.set(full);
    await this.write(stored);
    return full;
  }

  /** 貼進書的最後面；書滿了就不貼，留在底片匣 */
  paste(id: string): Promise<void> {
    const photo = this.all().get(id);
    if (!photo || photo.book || this.full(photo.island)) return Promise.resolve();
    const last = this.book(photo.island).at(-1)?.book?.order ?? -1;
    return this.update(id, freshPrint(last + 1, photo.taken, photo.shape));
  }

  /** 從書上拿下來，放回底片匣 */
  unpaste(id: string): Promise<void> {
    return this.update(id, null);
  }

  /** 改貼在書裡的樣子（裁切、縮放、旋轉） */
  async update(id: string, book: Print | null): Promise<void> {
    const photo = this.all().get(id);
    if (!photo) return;
    const next = { ...photo, book: book && tidyPrint(book) };
    this.set(next);
    await this.write(next);
  }

  /** 書裡的這張跟前一張（-1）或後一張（1）換位置 */
  async move(id: string, step: -1 | 1): Promise<void> {
    const photo = this.all().get(id);
    if (!photo?.book) return;
    const list = this.book(photo.island);
    const i = list.findIndex((p) => p.id === id);
    const other = list[i + step];
    if (!other?.book) return;
    const [a, b] = [photo.book.order, other.book.order];
    await this.update(photo.id, { ...photo.book, order: b });
    await this.update(other.id, { ...other.book, order: a });
  }

  /** 丟掉 */
  async discard(id: string): Promise<void> {
    const photo = this.all().get(id);
    if (!photo) return;
    URL.revokeObjectURL(photo.url);
    const next = new Map(this.all());
    next.delete(id);
    this.all.set(next);
    const db = await this.open();
    if (!db) return;
    try {
      await request(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id));
    } catch (err) {
      console.warn('照片刪不掉', err);
    }
  }

  markVisited(island: RideIsland): void {
    const next = new Set(this.visited()).add(island);
    this.visited.set(next);
    save(VISITED_KEY, [...next]);
  }

  /** 最早那張照片什麼時候拍的；一張都沒有是 null */
  oldest(): number | null {
    const taken = [...this.all().values()].map((p) => p.taken);
    return taken.length ? Math.min(...taken) : null;
  }

  /** 拍到了這座島的這些東西（清單上沒有的不算） */
  markFound(island: RideIsland, ids: readonly string[]): void {
    const list = this.found()[island] ?? [];
    const fresh = sightsOf(island).filter((s) => ids.includes(s) && !list.includes(s));
    if (!fresh.length) return;
    const next = { ...this.found(), [island]: [...list, ...fresh] };
    this.found.set(next);
    save(FOUND_KEY, next);
  }

  private set(photo: Photo): void {
    this.all.set(new Map(this.all()).set(photo.id, photo));
  }

  private async write(photo: Stored | Photo): Promise<void> {
    const db = await this.open();
    if (!db) return;
    const { url: _url, ...stored } = photo as Photo;
    try {
      await request(db.transaction(STORE, 'readwrite').objectStore(STORE).put(stored, stored.id));
    } catch (err) {
      console.warn('照片存不進瀏覽器', err);
    }
  }

  private async read(): Promise<void> {
    this.visited.set(new Set([...readVisited(), ...this.visited()]));
    this.found.set(mergeFound(readFound(), this.found()));
    const db = await this.open();
    if (!db) return;
    const stored = await request<Stored[]>(db.transaction(STORE).objectStore(STORE).getAll());
    const next = new Map(this.all());
    for (const p of stored) {
      if (!isRideIsland(p.island) || next.has(p.id)) continue; // 這次頁面上剛改的比資料庫裡的新
      next.set(p.id, {
        ...p,
        stamp: p.stamp ?? null,
        cast: Array.isArray(p.cast) ? p.cast : [],
        shape: p.shape === 'tall' ? 'tall' : 'wide',
        book: p.book && tidyPrint(p.book),
        url: URL.createObjectURL(p.image),
      });
    }
    this.all.set(next);
    // 以前的照片、明信片：主角和入鏡的東西都算拍到過
    for (const { island, subject, cast } of next.values())
      this.markFound(island, [...(subject ? [subject] : []), ...cast.map((m) => m.id)]);
  }

  private open(): Promise<IDBDatabase | null> {
    this.db ??= new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 2);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        const photos = db.createObjectStore(STORE);
        if (e.oldVersion < 1 || !db.objectStoreNames.contains(OLD_STORE)) return;
        // 第 1 版的明信片搬過來，貼在書裡
        const old = req.transaction!.objectStore(OLD_STORE);
        const all = old.getAll();
        all.onsuccess = () => {
          const cards = (
            all.result as { island: string; spot: string; taken: number; image: Blob }[]
          )
            .filter((c) => isRideIsland(c.island))
            .sort((a, b) => a.taken - b.taken);
          cards.forEach((c, i) => {
            const id = `${c.island}/${c.taken}`;
            const photo: Stored = {
              id,
              island: c.island as RideIsland,
              taken: c.taken,
              image: c.image,
              score: null,
              notes: [],
              comment: null,
              subject: c.spot,
              cast: [],
              stamp: null,
              shape: 'wide',
              book: freshPrint(i, c.taken),
            };
            photos.put(photo, id);
          });
          db.deleteObjectStore(OLD_STORE);
        };
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null); // 無痕模式之類的：照片只活在這次的頁面上
    });
    return this.db;
  }
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存不了就算了
  }
}

function readVisited(): Set<RideIsland> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(VISITED_KEY) ?? '[]');
    return new Set(Array.isArray(list) ? list.filter(isRideIsland) : []);
  } catch {
    return new Set();
  }
}

function readFound(): Partial<Record<RideIsland, Sight[]>> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(FOUND_KEY) ?? '{}');
    if (!data || typeof data !== 'object') return {};
    const out: Partial<Record<RideIsland, Sight[]>> = {};
    for (const [island, spots] of Object.entries(data)) {
      if (!isRideIsland(island) || !Array.isArray(spots)) continue;
      out[island] = sightsOf(island).filter((s) => spots.includes(s));
    }
    return out;
  } catch {
    return {};
  }
}

function mergeFound(
  a: Partial<Record<RideIsland, Sight[]>>,
  b: Partial<Record<RideIsland, Sight[]>>,
): Partial<Record<RideIsland, Sight[]>> {
  const out = { ...a };
  for (const [island, spots] of Object.entries(b) as [RideIsland, Sight[]][]) {
    out[island] = [...new Set([...(out[island] ?? []), ...spots])];
  }
  return out;
}
