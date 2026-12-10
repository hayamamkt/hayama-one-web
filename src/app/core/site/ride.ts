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

// ---------------------------------------------------------------- 星星挑戰

/** 挑戰連結的網址參數：/ride/<島>/?challenge=2225（吃完全部星星的時間，以 0.1 秒為單位，2225 = 3:42.5） */
export const CHALLENGE_PARAM = 'challenge';

/** 時間（秒）寫成 3:42.5；不到一分鐘寫成 0:42.5 */
export function formatTime(seconds: number): string {
  const tenths = Math.max(0, Math.round(seconds * 10));
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${tenths % 10}`;
}

/** 秒 → 網址參數 */
export const challengeValue = (seconds: number): string => String(Math.round(seconds * 10));

/** 網址參數 → 秒；不是合理的時間（亂打、負的、超過一小時）就當作沒有挑戰 */
export function parseChallenge(value: string | null | undefined): number | null {
  if (!value || !/^\d{1,5}$/.test(value)) return null;
  const seconds = Number(value) / 10;
  return seconds > 0 && seconds < 3600 ? seconds : null;
}

/** 以前比的是騎一圈，現在比的是吃完全部星星，兩種時間不能放在一起比，所以換一個新的鍵 */
const BEST_KEY = 'hayama.ride.stars';

/** 每座島吃完全部星星的最佳紀錄（秒），記在訪客自己的瀏覽器 */
export const bestRuns = {
  all(): Partial<Record<RideIsland, number>> {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}');
      if (!data || typeof data !== 'object') return {};
      return Object.fromEntries(
        Object.entries(data).filter(
          ([island, t]) => isRideIsland(island) && typeof t === 'number' && t > 0,
        ),
      );
    } catch {
      return {};
    }
  },
  get(island: RideIsland): number | null {
    return this.all()[island] ?? null;
  },
  /** 比原本的快才記；回傳是不是新紀錄 */
  offer(island: RideIsland, seconds: number): boolean {
    const old = this.get(island);
    if (old !== null && old <= seconds) return false;
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify({ ...this.all(), [island]: seconds }));
    } catch {
      // 存不了也算新紀錄，只是下次就忘了
    }
    return true;
  },
};
