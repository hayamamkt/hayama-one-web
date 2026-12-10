/**
 * 出海騎車的換裝：騎士的帽子、上衣、褲子、鞋子，和腳踏車的顏色、籃子。
 * 存在訪客自己的瀏覽器；3D 那邊照模型裡的材質名稱（outfit_*）改顏色，見 tools/blender/ride_bike.py。
 * 名稱、按鈕文字在字典的 ride.wardrobe。
 */

export const HATS = ['helmet', 'straw', 'cap'] as const;
export type Hat = (typeof HATS)[number];

export const PANTS = ['shorts', 'long'] as const;
export type Pants = (typeof PANTS)[number];

export interface Outfit {
  /** 皮膚、頭髮（跟著選的人走，不另外換） */
  skin: string;
  hair: string;
  hat: Hat;
  hatColor: string;
  shirt: string;
  pants: Pants;
  pantsColor: string;
  shoe: string;
  frame: string;
  basket: boolean;
}

/** 可以換顏色的部位，和各自的色盤（第一個是預設那一套的顏色） */
export const PALETTE = {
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
  shirt: ['#4FB3A9', '#FFD45C', '#F7F4EE', '#E0452F', '#F49AC1', '#3F6FA8', '#8E7CC3', '#2B2F36'],
  pantsColor: ['#2E3440', '#3F6FA8', '#F7F4EE', '#C9A779', '#8E7CC3', '#6F8F4E'],
  shoe: ['#F7F4EE', '#E0452F', '#2B2F36', '#F49AC1', '#E8A93A', '#3F6FA8'],
  frame: ['#7B4DFF', '#6CC4A1', '#E0452F', '#F7F4EE', '#3F6FA8', '#E8A93A', '#F49AC1', '#2B2F36'],
} as const satisfies Record<string, readonly string[]>;

export type PalettePart = keyof typeof PALETTE;

/** 選人：一鍵換成一整套（皮膚、頭髮也一起換） */
export const RIDERS = {
  umi: {
    skin: '#F2C7A5',
    hair: '#4A3426',
    hat: 'helmet',
    hatColor: '#7B4DFF',
    shirt: '#4FB3A9',
    pants: 'shorts',
    pantsColor: '#2E3440',
    shoe: '#F7F4EE',
    frame: '#7B4DFF',
    basket: true,
  },
  aoi: {
    skin: '#E8B48E',
    hair: '#2B1E18',
    hat: 'straw',
    hatColor: '#E8A93A',
    shirt: '#FFD45C',
    pants: 'shorts',
    pantsColor: '#F7F4EE',
    shoe: '#E0452F',
    frame: '#6CC4A1',
    basket: true,
  },
  misaki: {
    skin: '#C98E63',
    hair: '#1E1A17',
    hat: 'cap',
    hatColor: '#E0452F',
    shirt: '#F7F4EE',
    pants: 'long',
    pantsColor: '#3F6FA8',
    shoe: '#2B2F36',
    frame: '#E0452F',
    basket: false,
  },
  sakura: {
    skin: '#F6D3BC',
    hair: '#8A5A3B',
    hat: 'helmet',
    hatColor: '#F49AC1',
    shirt: '#F7F4EE',
    pants: 'long',
    pantsColor: '#8E7CC3',
    shoe: '#F49AC1',
    frame: '#F7F4EE',
    basket: true,
  },
} as const satisfies Record<string, Outfit>;

export type Rider = keyof typeof RIDERS;
export const RIDER_IDS = Object.keys(RIDERS) as Rider[];

export const DEFAULT_OUTFIT: Outfit = { ...RIDERS.umi };

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** 存起來的資料讀回來：缺的、亂掉的欄位用預設值補上 */
export function parseOutfit(data: unknown): Outfit {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const color = (key: keyof Outfit) => {
    const v = o[key];
    return typeof v === 'string' && HEX.test(v) ? v : (DEFAULT_OUTFIT[key] as string);
  };
  return {
    skin: color('skin'),
    hair: color('hair'),
    hat: HATS.includes(o['hat'] as Hat) ? (o['hat'] as Hat) : DEFAULT_OUTFIT.hat,
    hatColor: color('hatColor'),
    shirt: color('shirt'),
    pants: PANTS.includes(o['pants'] as Pants) ? (o['pants'] as Pants) : DEFAULT_OUTFIT.pants,
    pantsColor: color('pantsColor'),
    shoe: color('shoe'),
    frame: color('frame'),
    basket: typeof o['basket'] === 'boolean' ? o['basket'] : DEFAULT_OUTFIT.basket,
  };
}

/** 現在這一套是哪個人的原樣（換過任何一件就不是了） */
export function riderOf(outfit: Outfit): Rider | null {
  return (
    RIDER_IDS.find((id) =>
      (Object.keys(RIDERS[id]) as (keyof Outfit)[]).every((k) => RIDERS[id][k] === outfit[k]),
    ) ?? null
  );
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
