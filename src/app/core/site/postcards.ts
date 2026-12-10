import { Injectable, signal } from '@angular/core';
import { isRideIsland, type RideIsland, type RideSpot } from './ride';

/**
 * 訪客的旅行手帳：出海騎車拍到的明信片，存在訪客自己的瀏覽器（IndexedDB，照片放 localStorage 太大）。
 * 一個打卡點只留一張，重拍就換成新的。跟葉山的信箱無關，也不會上傳到任何地方。
 */
export interface Postcard {
  island: RideIsland;
  spot: RideSpot;
  /** 拍的時間（毫秒） */
  taken: number;
  image: Blob;
  /** 給 <img> 用的網址（URL.createObjectURL） */
  url: string;
}

type Stored = Omit<Postcard, 'url'>;

const DB = 'hayama-ride';
const STORE = 'postcards';
const VISITED_KEY = 'hayama.ride.visited';

export const postcardKey = (island: string, spot: string): string => `${island}/${spot}`;

@Injectable({ providedIn: 'root' })
export class Postcards {
  /** postcardKey → 明信片；還沒讀完（或伺服器端）是空的 */
  readonly cards = signal<ReadonlyMap<string, Postcard>>(new Map());
  /** 去過的島（就算一張都沒拍到，手帳裡也不再是問號） */
  readonly visited = signal<ReadonlySet<RideIsland>>(new Set());

  private db: Promise<IDBDatabase | null> | null = null;
  private loading: Promise<void> | null = null;

  /** 第一次要用時才打開資料庫、讀出全部（只在瀏覽器裡呼叫） */
  load(): Promise<void> {
    return (this.loading ??= this.read());
  }

  private async read(): Promise<void> {
    this.visited.set(new Set([...readVisited(), ...this.visited()]));
    const db = await this.open();
    if (!db) return;
    const all = await request<Stored[]>(db.transaction(STORE).objectStore(STORE).getAll());
    const next = new Map(this.cards());
    for (const c of all) {
      // 這次頁面上剛拍的比資料庫裡的新
      if (!isRideIsland(c.island) || next.has(postcardKey(c.island, c.spot))) continue;
      next.set(postcardKey(c.island, c.spot), { ...c, url: URL.createObjectURL(c.image) });
    }
    this.cards.set(next);
  }

  /** 收進手帳（同一個打卡點的舊明信片換掉）；存不進資料庫也先放在這次的頁面上 */
  async save(island: RideIsland, spot: RideSpot, image: Blob): Promise<void> {
    const key = postcardKey(island, spot);
    const card: Stored = { island, spot, taken: Date.now(), image };
    const next = new Map(this.cards());
    const old = next.get(key);
    if (old) URL.revokeObjectURL(old.url);
    next.set(key, { ...card, url: URL.createObjectURL(image) });
    this.cards.set(next);
    const db = await this.open();
    if (!db) return;
    try {
      await request(db.transaction(STORE, 'readwrite').objectStore(STORE).put(card, key));
    } catch (err) {
      console.warn('明信片存不進瀏覽器', err);
    }
  }

  markVisited(island: RideIsland): void {
    const next = new Set(this.visited()).add(island);
    this.visited.set(next);
    try {
      localStorage.setItem(VISITED_KEY, JSON.stringify([...next]));
    } catch {
      // 存不了就算了
    }
  }

  private open(): Promise<IDBDatabase | null> {
    this.db ??= new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null); // 無痕模式之類的：手帳只活在這次的頁面上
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

function readVisited(): Set<RideIsland> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(VISITED_KEY) ?? '[]');
    return new Set(Array.isArray(list) ? list.filter(isRideIsland) : []);
  } catch {
    return new Set();
  }
}
