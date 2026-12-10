/**
 * 出海騎車可以去的島。每座島的模型和路網由 tools/blender/build_ride.py 產生：
 * /models/ride/<島>.glb、/models/ride/<島>.json。名稱在字典的 ride.islands。
 */
export const RIDE_ISLANDS = ['fuji', 'cape', 'sunflower'] as const;

export type RideIsland = (typeof RIDE_ISLANDS)[number];

/**
 * 每座島的打卡點（明信片），照網站上手帳排的順序。位置和鏡頭在 <島>.json 的 spots，
 * 名稱在字典的 ride.spots；兩邊的 id 要一樣（road.spec.ts 會檢查）
 */
export const RIDE_SPOTS = {
  fuji: ['torii', 'pagoda', 'lake_torii', 'station'],
  cape: ['lighthouse', 'cliff', 'village'],
  sunflower: ['windmill', 'field', 'barn'],
} as const satisfies Record<RideIsland, readonly string[]>;

/** 明信片郵票的圖案和底色 */
export const RIDE_STAMPS: Record<RideIsland, { icon: string; tint: string }> = {
  fuji: { icon: '🗻', tint: '#E0452F' },
  cape: { icon: '🗼', tint: '#3F6FA8' },
  sunflower: { icon: '🌻', tint: '#E8A93A' },
};

export type RideSpot = (typeof RIDE_SPOTS)[RideIsland][number];

export const isRideIsland = (s: string | undefined | null): s is RideIsland =>
  (RIDE_ISLANDS as readonly string[]).includes(s ?? '');

/**
 * 出海：隨便抽一座島，但不要跟上一次一樣（只有一座島時就只能是它）。
 * random 可以換掉，測試才抽得準
 */
export function pickIsland(last: string | null, random = Math.random): RideIsland {
  const pool = RIDE_ISLANDS.filter((island) => island !== last);
  const from = pool.length ? pool : RIDE_ISLANDS;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}

const LAST_KEY = 'hayama.ride.last';

/** 上一次去的島（瀏覽器記得；無痕模式或伺服器端就當作沒去過） */
export const lastIsland = {
  get(): string | null {
    try {
      return localStorage.getItem(LAST_KEY);
    } catch {
      return null;
    }
  },
  set(island: RideIsland): void {
    try {
      localStorage.setItem(LAST_KEY, island);
    } catch {
      // 存不了就算了，頂多下次抽到同一座
    }
  },
};
