import { ITEMS, LOOKS, type Part, PARTS, RIDERS, type RiderId, RULES } from './rider-kit';

/**
 * 出海騎車的換裝：誰來騎（女孩、男孩、大姊姊、大哥哥），每個部位挑第幾號（衣服清單在 rider-kit.ts），
 * 腳踏車的顏色和籃子。存在訪客自己的瀏覽器；3D 那邊照模型裡的物件名稱換衣服、照材質名稱 outfit_* 上色
 * （見 pages/ride/three/rider.ts）。名稱、按鈕文字在字典的 ride.wardrobe。
 */
export interface Outfit {
  rider: RiderId;
  /** 每個部位選 ITEMS 裡的第幾個 */
  pick: Readonly<Record<Part, number>>;
  frame: string;
  basket: boolean;
}

/** 車架的色票（第一個是預設：交接來的車子原本的薄荷綠） */
export const FRAME_COLORS: readonly string[] = [
  '#82C4A8',
  '#7B4DFF',
  '#E0452F',
  '#F7F4EE',
  '#3F6FA8',
  '#E8A93A',
  '#F49AC1',
  '#2B2F36',
];

/** 換成某個人：穿上他的預設造型，車子照舊 */
export const lookOf = (rider: RiderId, from?: Outfit): Outfit => ({
  rider,
  pick: { ...LOOKS[rider].pick },
  frame: from?.frame ?? FRAME_COLORS[0],
  basket: from?.basket ?? true,
});

export const DEFAULT_OUTFIT: Outfit = lookOf('girl');

/** 換裝面板選人的大頭照（tools/ride-kit/portraits.mjs 拍的） */
export const faceImage = (rider: RiderId) => `/art/ride/riders/${rider}.webp`;

/** 這一套穿的上衣是洋裝這種「不用再穿下身」的嗎 */
export const noBottom = (pick: Outfit['pick']): boolean =>
  (RULES.noBottom as readonly string[]).includes(ITEMS.top[pick.top].value);

/** 這一套裡有沒有後來做的髮型、衣服（放在另一個模型檔，挑了才下載） */
export const needsExtra = ({ pick }: Outfit): boolean =>
  PARTS.some((part) => ITEMS[part][pick[part]]?.extra);

/**
 * 存起來的資料讀回來：缺的、亂掉的欄位用那個人的預設值補上。
 * 舊版（男生女生、三種上衣那時候）存的：女生換成女孩、男生換成男孩，車子的顏色和籃子留著
 */
export function parseOutfit(data: unknown): Outfit {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const old = o['gender'];
  const rider: RiderId = RIDERS.includes(o['rider'] as RiderId)
    ? (o['rider'] as RiderId)
    : old === 'boy'
      ? 'boy'
      : 'girl';
  const base = LOOKS[rider].pick;
  const saved = (o['pick'] && typeof o['pick'] === 'object' ? o['pick'] : {}) as Record<
    string,
    unknown
  >;
  const pick = Object.fromEntries(
    PARTS.map((part) => {
      const n = saved[part];
      const ok = Number.isInteger(n) && (n as number) >= 0 && (n as number) < ITEMS[part].length;
      return [part, ok ? (n as number) : base[part]];
    }),
  ) as Record<Part, number>;
  const frame = typeof o['frame'] === 'string' ? o['frame'].toUpperCase() : '';
  return {
    rider,
    pick,
    frame: FRAME_COLORS.includes(frame) ? frame : FRAME_COLORS[0],
    basket: typeof o['basket'] === 'boolean' ? o['basket'] : true,
  };
}

const KEY = 'hayama.ride.outfit';

export const outfitMemory = {
  get(): Outfit {
    try {
      return parseOutfit(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      return lookOf('girl');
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
