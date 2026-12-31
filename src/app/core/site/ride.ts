/**
 * 可以騎腳踏車的島。home 是本島（首頁那座葉山的島，模型由 tools/blender/build_island.py 產生，
 * 跟首頁共用 /models/island.glb，路網在 /models/ride/home.json）；其他是搭小帆船出海去的島，
 * 模型和路網由 tools/blender/build_ride.py 產生：/models/ride/<島>.glb、.json。名稱在字典的 ride.islands。
 */
export const RIDE_ISLANDS = ['home', 'fuji', 'cape', 'sunflower'] as const;

export type RideIsland = (typeof RIDE_ISLANDS)[number];

/** 本島：門口牽腳踏車就能騎，不用搭船 */
export const HOME_ISLAND = 'home' satisfies RideIsland;

/** 搭小帆船出海才到得了的島 */
export type SeaIsland = Exclude<RideIsland, 'home'>;
export const SEA_ISLANDS = RIDE_ISLANDS.filter(
  (island): island is SeaIsland => island !== HOME_ISLAND,
);

/**
 * 已經開放的離島，出一座加一座（例如 ['fuji']）。沒列在這裡的，照片書、出海抽島、公告都不會提到，
 * 直接打網址會導回首頁；加進來，那座島的公告（notices.ts 的 SEA_NOTICES）會一起貼出來
 */
export const OPEN_SEA: readonly SeaIsland[] = [];

/** 小帆船營業了沒：一座離島都還沒開，首頁的小帆船就寫「即將營業」，騎車頁也不給出海的按鈕 */
export const SEA_OPEN = OPEN_SEA.length > 0;

/** 這座島現在去得了嗎：本島隨時都能騎，離島要看開放了沒 */
export const isOpenIsland = (island: RideIsland): boolean =>
  island === HOME_ISLAND || OPEN_SEA.includes(island);

/** 現在去得了的島：照片書只擺這幾本，沒開放的先收起來（照片還留在瀏覽器裡） */
export const OPEN_ISLANDS = RIDE_ISLANDS.filter(isOpenIsland);

/** 每座島的模型放在哪（不含副檔名；另外還有 .plants.glb） */
export const rideModel = (island: RideIsland): string =>
  island === HOME_ISLAND ? '/models/island' : `/models/ride/${island}`;

/**
 * 每座島的打卡點（明信片），照網站上手帳排的順序。位置和鏡頭在 <島>.json 的 spots，
 * 名稱在字典的 ride.spots；兩邊的 id 要一樣（road.spec.ts 會檢查）
 */
export const RIDE_SPOTS = {
  home: ['room', 'plaza', 'hangar', 'arcade', 'tower', 'lot', 'board', 'scarecrow', 'works'],
  fuji: ['torii', 'pagoda', 'lake_torii', 'station'],
  cape: ['lighthouse', 'cliff', 'village'],
  sunflower: ['windmill', 'field', 'barn'],
} as const satisfies Record<RideIsland, readonly string[]>;

/** 明信片郵票的圖案和底色 */
export const RIDE_STAMPS: Record<RideIsland, { icon: string; tint: string }> = {
  home: { icon: '🚲', tint: '#7B4DFF' },
  fuji: { icon: '🗻', tint: '#E0452F' },
  cape: { icon: '🗼', tint: '#3F6FA8' },
  sunflower: { icon: '🌻', tint: '#E8A93A' },
};

export type RideSpot = (typeof RIDE_SPOTS)[RideIsland][number];

export const isRideIsland = (s: string | undefined | null): s is RideIsland =>
  (RIDE_ISLANDS as readonly string[]).includes(s ?? '');

/**
 * 出海：從開放的離島隨便抽一座，但不要跟上一次一樣（只有一座島時就只能是它）。
 * random、open 可以換掉，測試才抽得準
 */
export function pickIsland(
  last: string | null,
  random = Math.random,
  open: readonly SeaIsland[] = OPEN_SEA,
): SeaIsland {
  const pool = open.filter((island) => island !== last);
  const from = pool.length ? pool : open;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}

// ---------------------------------------------------------------- 兩種玩法

/**
 * 同一座島有兩種騎法：
 * - tour       逛島：按住踩踏板悠閒地騎，騎到打卡點停下來拍明信片，騎回碼頭就算逛完一圈
 * - challenge  挑戰：路上擺滿星星，比誰吃完全部星星最快；踩踏板要左右腳輪流、抓節奏
 */
export const RIDE_MODES = ['tour', 'challenge'] as const;
export type RideMode = (typeof RIDE_MODES)[number];

/** 網址參數：/ride/<島>/?mode=challenge（挑戰連結 ?challenge= 一定是挑戰） */
export const MODE_PARAM = 'mode';

export const parseMode = (value: string | null | undefined): RideMode | null =>
  (RIDE_MODES as readonly string[]).includes(value ?? '') ? (value as RideMode) : null;

const DONE_KEY = 'hayama.ride.done';

/**
 * 每座島完成過哪幾種玩法（逛島騎回碼頭、挑戰吃完全部星星），記在訪客自己的瀏覽器。
 * 本島兩種都完成過，小帆船才會載人出海
 */
export const rideProgress = {
  all(): Partial<Record<RideIsland, RideMode[]>> {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? '{}');
      if (!data || typeof data !== 'object') return {};
      return Object.fromEntries(
        Object.entries(data)
          .filter(([island, modes]) => isRideIsland(island) && Array.isArray(modes))
          .map(([island, modes]) => [
            island,
            (modes as unknown[]).filter((m) => parseMode(String(m))),
          ]),
      );
    } catch {
      return {};
    }
  },
  done(island: RideIsland): RideMode[] {
    return this.all()[island] ?? [];
  },
  /** 記下完成了；回傳是不是第一次完成 */
  finish(island: RideIsland, mode: RideMode): boolean {
    const done = this.done(island);
    if (done.includes(mode)) return false;
    try {
      localStorage.setItem(DONE_KEY, JSON.stringify({ ...this.all(), [island]: [...done, mode] }));
    } catch {
      // 存不了就算了，這次頁面上還是當作完成
    }
    return true;
  },
};

/** 小帆船可以出海了嗎：本島逛過、也挑戰過 */
export const canSail = (done: readonly RideMode[] = rideProgress.done(HOME_ISLAND)): boolean =>
  RIDE_MODES.every((mode) => done.includes(mode));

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

/**
 * 不算「按了別的鍵」的鍵：單按修飾鍵、Tab（換焦點）、功能鍵等。
 * 拍照時按這些不會跳出「結束拍照嗎？」，問的時候按這些也不算「按任意鍵繼續拍」
 */
export function isQuietKey(code: string): boolean {
  return (
    /^(Control|Alt|Meta|OS)(Left|Right)?$/.test(code) ||
    /^F\d+$/.test(code) ||
    ['Tab', 'CapsLock', 'NumLock', 'ScrollLock', 'ContextMenu', 'Fn', 'Unidentified', ''].includes(
      code,
    )
  );
}
