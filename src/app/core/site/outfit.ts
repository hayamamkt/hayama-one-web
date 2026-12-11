import LOOK_DATA from './ride-looks.json';

/**
 * 出海騎車的換裝：騎士是男生還是女生、穿哪一套、戴什麼帽子，和腳踏車的顏色、籃子。
 * 存在訪客自己的瀏覽器；3D 那邊照模型裡的物件名稱（rider_*）換衣服、照材質名稱（outfit_*）上色，
 * 見 tools/blender/ride_rider.py。
 * 穿搭的資料在 ride-looks.json：Blender 也讀這份，算出換裝面板的小圖（tools/blender/ride_looks.py）。
 * 名稱、按鈕文字在字典的 ride.wardrobe。
 */

export const GENDERS = ['girl', 'boy'] as const;
export type Gender = (typeof GENDERS)[number];

export const HATS = ['none', 'helmet', 'straw', 'cap'] as const;
export type Hat = (typeof HATS)[number];

/** 一套穿搭：上衣的款式和顏色、褲子的長短和顏色、鞋子；hat 是戴帽子時帽子的顏色 */
export interface Look {
  top: 'sweater' | 'hoodie' | 'tee';
  topColor: string;
  pants: 'long' | 'shorts';
  pantsColor: string;
  shoe: string;
  hat: string;
}

export const LOOKS = LOOK_DATA as Record<keyof typeof LOOK_DATA, Look>;
export type LookId = keyof typeof LOOK_DATA;
export const LOOK_IDS = Object.keys(LOOKS) as LookId[];

export interface Outfit {
  gender: Gender;
  look: LookId;
  hat: Hat;
  frame: string;
  basket: boolean;
}

/** 腳踏車的顏色 */
export const FRAMES = [
  '#7B4DFF',
  '#6CC4A1',
  '#E0452F',
  '#F7F4EE',
  '#3F6FA8',
  '#E8A93A',
  '#F49AC1',
  '#2B2F36',
] as const;

export const DEFAULT_OUTFIT: Outfit = {
  gender: 'girl',
  look: 'campus',
  hat: 'none',
  frame: FRAMES[0],
  basket: true,
};

/** 換裝面板的小圖（Blender 算的） */
export const lookImage = (gender: Gender, look: LookId) => `/art/ride/looks/${gender}-${look}.webp`;
export const faceImage = (gender: Gender) => `/art/ride/looks/face-${gender}.webp`;

/** 存起來的資料讀回來：缺的、亂掉的（或舊版的）欄位用預設值補上 */
export function parseOutfit(data: unknown): Outfit {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const pick = <T>(list: readonly T[], v: unknown, fallback: T) =>
    list.includes(v as T) ? (v as T) : fallback;
  return {
    gender: pick(GENDERS, o['gender'], DEFAULT_OUTFIT.gender),
    look: pick(LOOK_IDS, o['look'], DEFAULT_OUTFIT.look),
    hat: pick(HATS, o['hat'], DEFAULT_OUTFIT.hat),
    frame: pick(FRAMES as readonly string[], o['frame'], DEFAULT_OUTFIT.frame),
    basket: typeof o['basket'] === 'boolean' ? o['basket'] : DEFAULT_OUTFIT.basket,
  };
}

const KEY = 'hayama.ride.outfit';

export const outfitMemory = {
  get(): Outfit {
    try {
      return parseOutfit(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      return { ...DEFAULT_OUTFIT };
    }
  },
  set(outfit: Outfit): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(outfit));
    } catch {
      // 存不了就算了，下次換回預設的那一套
    }
  },
};
