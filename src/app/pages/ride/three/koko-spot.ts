import { Vector3 } from 'three';

/** 小舖蓋在哪、正面（+z）轉多少 */
export interface ShopSpot {
  at: Vector3;
  facing: number;
}
/** 本島的小舖：下碼頭的左手邊，跟右邊的吊飾架隔著路相對；正面轉向騎過來的人。離島的分店寫在 <島>.json 的 shop */
export const HOME_SHOP: ShopSpot = { at: new Vector3(-40.9, 0.98, 42.4), facing: 0.5 };
export const SHOP_SIZE = 1.2;
/** 地板的半寬、半深（公尺），底下不長草 */
const HALF_W = 1.7;
const HALF_D = 1.2;

/** 這裡是小舖的地板嗎（鋪草皮時跳過） */
export function onShopFloor({ at, facing }: ShopSpot, x: number, z: number): boolean {
  const [dx, dz] = [x - at.x, z - at.z];
  const [c, s] = [Math.cos(facing), Math.sin(facing)];
  return Math.abs(dx * c - dz * s) < HALF_W && Math.abs(dx * s + dz * c) < HALF_D;
}
