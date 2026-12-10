/**
 * 出海騎車可以去的島。每座島的模型和路網由 tools/blender/build_ride.py 產生：
 * /models/ride/<島>.glb、/models/ride/<島>.json。名稱在字典的 ride.islands。
 */
export const RIDE_ISLANDS = ['fuji', 'cape', 'sunflower'] as const;

export type RideIsland = (typeof RIDE_ISLANDS)[number];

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
