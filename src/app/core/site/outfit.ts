/**
 * 出海騎車的換裝：騎士是男生還是女生；帽子、上衣、褲子的款式和顏色；鞋子的顏色；腳踏車的顏色和籃子。
 * 存在訪客自己的瀏覽器；3D 那邊照模型裡的物件名稱（rider_*）換衣服、照材質名稱（outfit_*）上色，
 * 見 tools/blender/ride_rider.py。換裝面板選男生女生的大頭照是 Blender 算的（tools/blender/ride_faces.py）。
 * 名稱、按鈕文字在字典的 ride.wardrobe。
 */

export const GENDERS = ['girl', 'boy'] as const;
export type Gender = (typeof GENDERS)[number];

export const HATS = ['none', 'helmet', 'straw', 'cap'] as const;
export type Hat = (typeof HATS)[number];

export const TOPS = ['sweater', 'hoodie', 'tee'] as const;
export type Top = (typeof TOPS)[number];

export const PANTS = ['long', 'shorts'] as const;
export type Pants = (typeof PANTS)[number];

export interface Outfit {
  gender: Gender;
  hat: Hat;
  hatColor: string;
  top: Top;
  topColor: string;
  pants: Pants;
  pantsColor: string;
  shoe: string;
  frame: string;
  basket: boolean;
}

/** 可以挑顏色的部位 */
export type Paint = 'hatColor' | 'topColor' | 'pantsColor' | 'shoe' | 'frame';

/** 每個部位的色票（第一個是預設） */
export const PALETTE: Record<Paint, readonly string[]> = {
  hatColor: [
    '#7B4DFF',
    '#E0452F',
    '#F49AC1',
    '#E8A93A',
    '#3F6FA8',
    '#4FB3A9',
    '#2B2F36',
    '#F7F4EE',
  ],
  topColor: [
    '#F4F2EE',
    '#FFD45C',
    '#4FB3A9',
    '#E0452F',
    '#F49AC1',
    '#3F6FA8',
    '#8E7CC3',
    '#C9A779',
    '#2B2F36',
  ],
  pantsColor: ['#2B2F36', '#3F6FA8', '#F7F4EE', '#C9A779', '#8E7CC3', '#6F8F4E'],
  shoe: ['#F7F4EE', '#E0452F', '#2B2F36', '#F49AC1', '#E8A93A', '#3F6FA8'],
  frame: ['#7B4DFF', '#6CC4A1', '#E0452F', '#F7F4EE', '#3F6FA8', '#E8A93A', '#F49AC1', '#2B2F36'],
};

export const DEFAULT_OUTFIT: Outfit = {
  gender: 'girl',
  hat: 'none',
  hatColor: PALETTE.hatColor[0],
  top: 'sweater',
  topColor: PALETTE.topColor[0],
  pants: 'long',
  pantsColor: PALETTE.pantsColor[0],
  shoe: PALETTE.shoe[0],
  frame: PALETTE.frame[0],
  basket: true,
};

/** 換裝面板選男生女生的大頭照（Blender 算的） */
export const faceImage = (gender: Gender) => `/art/ride/faces/${gender}.webp`;

/** 存起來的資料讀回來：缺的、亂掉的（或舊版的）欄位用預設值補上 */
export function parseOutfit(data: unknown): Outfit {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const pick = <K extends keyof Outfit>(key: K, list: readonly unknown[]): Outfit[K] =>
    list.includes(o[key]) ? (o[key] as Outfit[K]) : DEFAULT_OUTFIT[key];
  return {
    gender: pick('gender', GENDERS),
    hat: pick('hat', HATS),
    hatColor: pick('hatColor', PALETTE.hatColor),
    top: pick('top', TOPS),
    topColor: pick('topColor', PALETTE.topColor),
    pants: pick('pants', PANTS),
    pantsColor: pick('pantsColor', PALETTE.pantsColor),
    shoe: pick('shoe', PALETTE.shoe),
    frame: pick('frame', PALETTE.frame),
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
