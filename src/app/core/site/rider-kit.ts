/**
 * 騎士的衣櫃：三個人（小孩、女生大人、男生大人）共用的衣服清單、四個人的預設造型、換裝規則、兩台車的數字。
 * 從「六夏箱庭」交接的 catalog.json 轉過來（素材的來龍去脈見 tools/ride-kit/README.md）。
 * 交接的模型裡還有骰子髮夾、骰子 T 恤、骰子裙、骰子項鍊，衣服不要跟骰子扯上關係，所以沒放進清單（一直藏著）。
 * 每一項的順序就是存檔裡記的號碼，不要插隊或刪掉，要加就加在最後面；
 * 名稱在字典的 ride.wardrobe.items（照這裡的順序一一對應，outfit.spec.ts 會檢查）。
 */

/** 換裝面板上可以挑的部位（也是面板的順序） */
export const PARTS = [
  'skin',
  'hair',
  'hair_color',
  'hat',
  'glasses',
  'top',
  'top_color',
  'bottom',
  'bottom_color',
  'socks',
  'shoes',
  'shoes_color',
  'wear',
  'wear_color',
] as const;
export type Part = (typeof PARTS)[number];

export interface KitOption {
  /** 模型裡的物件名稱（Top_Hood…）或顏色（不含 #）；空字串是「不戴、不穿」或「原色」 */
  readonly value: string;
  /** 衣服本身的顏色（不含 #）：顏色選「原色」時用這個 */
  readonly color?: string;
  /** 顏色是固定的，不能換色（換裝面板就不放色票） */
  readonly fixed?: boolean;
}

export const ITEMS: Record<Part, readonly KitOption[]> = {
  skin: [
    { value: 'f5d8c6' },
    { value: 'fde9de' },
    { value: 'deb08d' },
    { value: 'b07f5e' },
    { value: '7d5642' },
  ],
  hair: [
    { value: 'Hair_Tails' },
    { value: 'Hair_Short' },
    { value: 'Hair_Boy' },
    { value: 'Hair_Bob' },
    { value: 'Hair_Long' },
    { value: 'Hair_Pony' },
    { value: 'Hair_Buns' },
    { value: 'Hair_Spiky' },
    { value: 'Hair_Curly' },
    { value: 'Hair_Buzz' },
  ],
  hair_color: [
    { value: '8a5a41' },
    { value: '4d3c3c' },
    { value: 'd9b777' },
    { value: 'd99aa5' },
    { value: '6c7f9e' },
    { value: 'd9d6d8' },
  ],
  hat: [
    { value: '' },
    { value: 'Hat_Straw' },
    { value: 'Hat_Cap' },
    { value: 'Hat_Beanie' },
    { value: 'Hat_Beret' },
    { value: 'Hat_Bow' },
    { value: 'Hat_Phones' },
    { value: 'Hat_Bucket' },
    { value: 'Hat_Helmet' },
  ],
  glasses: [
    { value: '' },
    { value: 'Face_Round' },
    { value: 'Face_Square' },
    { value: 'Face_Sun' },
    { value: 'Face_Band' },
  ],
  top: [
    { value: 'Top_Dress', color: 'e0705c' },
    { value: 'Top_Summer', color: '7fb2d6' },
    { value: 'Top_Shirt', color: 'f4f1e8' },
    { value: 'Top_Sailor', color: '3d5a85' },
    { value: 'Top_Hood', color: '8fae8b' },
    { value: 'Top_Jacket', color: '4f7fae' },
    { value: 'Top_Tank', color: 'e08a5b' },
    { value: 'Top_Polo', color: '6fa3a8' },
    { value: 'Top_Open', color: 'c96f5a' },
    { value: 'Top_Cardigan', color: 'c9a86a' },
    { value: 'Top_Puffer', color: '5c7a9c' },
    { value: 'Top_Suit', color: '4b5568' },
    { value: 'Top_Knit', color: 'a4584f' },
    { value: 'Top_Coat', color: 'c2a57c' },
    { value: 'Top_Frock', color: '8f9fcb' },
  ],
  top_color: [
    { value: '' },
    { value: '86a67f' },
    { value: 'e3a3ad' },
    { value: 'e2b65a' },
    { value: 'a596c8' },
    { value: '7fb2d6' },
    { value: 'd2604e' },
    { value: 'f4f1e8' },
    { value: '4a4a58' },
    { value: '9aa0a8' },
    { value: '3d5a85' },
    { value: '8a4a55' },
    { value: 'c79a3a' },
    { value: '4c7560' },
  ],
  bottom: [
    { value: 'Bottom_Shorts', color: '56688a' },
    { value: 'Bottom_Wide', color: '5a7096' },
    { value: 'Bottom_Jeans', color: '5b7396' },
    { value: 'Bottom_Jogger', color: '565b6b' },
    { value: 'Bottom_Pleat', color: '4d5f86' },
    { value: 'Bottom_Long', color: 'c9a27c' },
    { value: 'Bottom_Slacks', color: '4a4f5e' },
    { value: 'Bottom_Cargo', color: '8a8462' },
    { value: 'Bottom_Capri', color: 'b9a58a' },
    { value: 'Bottom_Tier', color: 'b98aa8' },
    { value: 'Bottom_Overall', color: '5f7fa6' },
  ],
  bottom_color: [
    { value: '' },
    { value: '4f5a4a' },
    { value: '6b4f5f' },
    { value: '5f5346' },
    { value: '4d4a66' },
    { value: '5b7396' },
    { value: 'b5594a' },
    { value: 'c4a878' },
    { value: '8b8d96' },
    { value: 'e6e0d2' },
    { value: '45424f' },
  ],
  socks: [
    { value: '', color: 'f6f2ea' },
    { value: 'Socks_Short', color: 'f6f2ea' },
    { value: 'Socks_Stripe', color: 'f6f2ea' },
    { value: 'Socks_Knee', color: 'f6f2ea' },
    { value: 'Socks_Knee', color: '45424f' },
    { value: 'Socks_Tights', color: '4b4653' },
  ],
  shoes: [
    { value: '', color: 'ffffff', fixed: true },
    { value: 'Shoes_Boot', color: '8a6248' },
    { value: 'Shoes_Sneaker', color: 'dd7f69' },
    { value: 'Shoes_High', color: '5fa58c' },
    { value: 'Shoes_Mary', color: '4a3a3c', fixed: true },
    { value: 'Shoes_Rain', color: 'e7bd4c' },
    { value: 'Shoes_Sandal', color: 'b98a5e', fixed: true },
    { value: 'Shoes_Slip', color: '3f6fb5', fixed: true },
  ],
  shoes_color: [
    { value: '' },
    { value: 'd2604e' },
    { value: 'e2b65a' },
    { value: '7fb8a4' },
    { value: '3d5a85' },
    { value: 'e3a3ad' },
    { value: '8a6248' },
    { value: '45424f' },
    { value: 'f0ece0' },
  ],
  /**
   * 身上的小東西：顏色畫在模型的頂點上（不是材質），換色是把主色換掉、明暗留著（rider.ts 的 dye）。
   * 反光背心（橘配黃條紋）、識別證（細節多）的顏色固定
   */
  wear: [
    { value: '', fixed: true },
    { value: 'Wear_Backpack', color: 'ad7740' },
    { value: 'Wear_Side', color: '6d7d5c' },
    { value: 'Wear_Scarf', color: 'c9544a' },
    { value: 'Wear_Apron', color: '446b56' },
    { value: 'Wear_Vest', fixed: true },
    { value: 'Wear_Badge', fixed: true },
  ],
  /** 小東西的顏色：跟鞋子同一組 */
  wear_color: [
    { value: '' },
    { value: 'd2604e' },
    { value: 'e2b65a' },
    { value: '7fb8a4' },
    { value: '3d5a85' },
    { value: 'e3a3ad' },
    { value: '8a6248' },
    { value: '45424f' },
    { value: 'f0ece0' },
  ],
};

/** 四個人：女孩、男孩騎小台，大姊姊、大哥哥騎大台 */
export const RIDERS = ['girl', 'boy', 'woman', 'man'] as const;
export type RiderId = (typeof RIDERS)[number];

/** 模型檔：/models/ride/kit/rider_<model>.glb */
export type RiderModel = 'kid' | 'woman' | 'man';

export interface RiderLook {
  readonly model: RiderModel;
  /** 臉的貼圖：/models/ride/kit/faces/<face>.png */
  readonly face: RiderId;
  /** 預設的穿搭：每個部位選第幾個 */
  readonly pick: Readonly<Record<Part, number>>;
}

export const LOOKS: Record<RiderId, RiderLook> = {
  girl: {
    model: 'kid',
    face: 'girl',
    pick: {
      skin: 0,
      hair: 0,
      hair_color: 0,
      hat: 0,
      glasses: 0,
      top: 0,
      top_color: 0,
      bottom: 4,
      bottom_color: 6,
      socks: 0,
      shoes: 1,
      shoes_color: 0,
      wear: 0,
      wear_color: 0,
    },
  },
  boy: {
    model: 'kid',
    face: 'boy',
    pick: {
      skin: 0,
      hair: 2,
      hair_color: 1,
      hat: 0,
      glasses: 0,
      top: 1,
      top_color: 3,
      bottom: 1,
      bottom_color: 0,
      socks: 2,
      shoes: 3,
      shoes_color: 0,
      wear: 0,
      wear_color: 0,
    },
  },
  woman: {
    model: 'woman',
    face: 'woman',
    pick: {
      skin: 0,
      hair: 1,
      hair_color: 0,
      hat: 0,
      glasses: 0,
      top: 1,
      top_color: 2,
      bottom: 0,
      bottom_color: 2,
      socks: 1,
      shoes: 2,
      shoes_color: 0,
      wear: 0,
      wear_color: 0,
    },
  },
  man: {
    model: 'man',
    face: 'man',
    pick: {
      skin: 0,
      hair: 2,
      hair_color: 1,
      hat: 0,
      glasses: 0,
      top: 1,
      top_color: 1,
      bottom: 0,
      bottom_color: 1,
      socks: 1,
      shoes: 2,
      shoes_color: 0,
      wear: 0,
      wear_color: 0,
    },
  },
};

/** 換裝規則：哪些東西會影響別的東西（帽子壓頭髮、鞋子包腳、長褲包靴子、洋裝不穿下身） */
export const RULES = {
  coversHair: ['Hat_Straw', 'Hat_Cap', 'Hat_Beanie', 'Hat_Beret', 'Hat_Bucket', 'Hat_Helmet'],
  closedShoes: ['Shoes_Boot', 'Shoes_Sneaker', 'Shoes_High', 'Shoes_Mary', 'Shoes_Rain'],
  longPants: ['Bottom_Jeans', 'Bottom_Jogger', 'Bottom_Slacks', 'Bottom_Cargo', 'Bottom_Overall'],
  noBottom: ['Top_Frock'],
} as const satisfies Record<string, readonly string[]>;

export type BikeModel = 'bike_kid' | 'bike_adult';

/** 車子的數字：輪子半徑（公尺）、踩一圈前進幾公尺 */
export const BIKES: Record<
  BikeModel,
  { readonly wheelRadius: number; readonly metresPerTurn: number }
> = {
  bike_kid: { wheelRadius: 0.198, metresPerTurn: 2.8 },
  bike_adult: { wheelRadius: 0.33, metresPerTurn: 4.4 },
};

/** 小孩騎小台、大人騎大台 */
export const bikeFor = (model: RiderModel): BikeModel =>
  model === 'kid' ? 'bike_kid' : 'bike_adult';

/** 騎車的姿勢：把手最多轉幾弧度（手還跟得上）、停車時車身往右斜多少、龍頭的轉軸 */
export const RIDE = {
  steer: 0.35,
  stopLean: 0.14,
  steerAxis: [0, 0.951, -0.309] as const,
};
