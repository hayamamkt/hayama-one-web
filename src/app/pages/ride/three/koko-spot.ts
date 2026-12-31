import { Vector3 } from 'three';

/** 小舖蓋在哪、正面（+z）轉多少 */
export interface ShopSpot {
  at: Vector3;
  facing: number;
}
/** 本島的小舖：下碼頭的左手邊，跟右邊的吊飾架隔著路相對；正面轉向騎過來的人。離島的分店寫在 <島>.json 的 shop */
export const HOME_SHOP: ShopSpot = { at: new Vector3(-40.9, 0.98, 42.4), facing: 0.5 };
export const SHOP_SIZE = 1.2;
/** 出租腳踏車停哪（本島才有）：小舖旁邊那塊平的草地。再往海邊會被椰子樹擋住，從首頁看不到 */
export const RENTAL: ShopSpot = { at: new Vector3(-45.2, 1.1, 34.9), facing: 0 };
/** 地板的半寬、半深（公尺），底下不長草 */
const SHOP_FLOOR = [1.7, 1.2] as const;
const RENTAL_FLOOR = [1.9, 2.6] as const;

/** 這裡是小舖的地板嗎（鋪草皮時跳過） */
export const onShopFloor = (shop: ShopSpot, x: number, z: number): boolean =>
  within(shop, SHOP_FLOOR, x, z);

/** 這裡是本島碼頭邊的小舖，或停出租腳踏車的地方嗎 */
export const onPierFloor = (x: number, z: number): boolean =>
  onShopFloor(HOME_SHOP, x, z) || within(RENTAL, RENTAL_FLOOR, x, z);

/** 島民要繞開的範圍（圓） */
export const PIER_KEEP_OUT = [
  { x: HOME_SHOP.at.x, z: HOME_SHOP.at.z, r: 2.2 },
  { x: RENTAL.at.x, z: RENTAL.at.z, r: 3 },
] as const;

/** 碼頭一帶（木棧道、小舖、吊飾架、出租腳踏車）留給客人：噗溜不進來。往南一路到海 */
const HARBOR = { west: -50, east: -27, north: 34 } as const;

/** (x, z) 離碼頭一帶不到 room 公尺嗎 */
export const nearHarbor = (x: number, z: number, room: number): boolean =>
  x > HARBOR.west - room && x < HARBOR.east + room && z > HARBOR.north - room;

function within(
  { at, facing }: ShopSpot,
  [halfW, halfD]: readonly [number, number],
  x: number,
  z: number,
): boolean {
  const [dx, dz] = [x - at.x, z - at.z];
  const [c, s] = [Math.cos(facing), Math.sin(facing)];
  return Math.abs(dx * c - dz * s) < halfW && Math.abs(dx * s + dz * c) < halfD;
}
