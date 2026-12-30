import { Vector3 } from 'three';

/** 小舖的位置：下碼頭的左手邊，跟右邊的吊飾架隔著路相對；正面（+z）轉向騎過來的人 */
export const SHOP_AT = new Vector3(-40.9, 0.98, 42.4);
export const SHOP_FACING = 0.5;
export const SHOP_SIZE = 1.2;
/** 地板的半寬、半深（公尺），底下不長草 */
const HALF_W = 1.7;
const HALF_D = 1.2;

/** 這裡是小舖的地板嗎（鋪草皮時跳過） */
export function onShopFloor(x: number, z: number): boolean {
  const [dx, dz] = [x - SHOP_AT.x, z - SHOP_AT.z];
  const [c, s] = [Math.cos(SHOP_FACING), Math.sin(SHOP_FACING)];
  return Math.abs(dx * c - dz * s) < HALF_W && Math.abs(dx * s + dz * c) < HALF_D;
}
