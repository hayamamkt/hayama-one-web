import type { BuildingId } from '../../core/site/island';
import type { Anchors, IslandData, View } from './three/island-scene';

/**
 * 換頁離開首頁再回來時，要記得的事。3D 場景本身留在 three/island-3d.ts 裡不拆掉，
 * 這裡只放首頁一打開就要用的狀態（不能 import three，首頁的主程式才不會變胖）：
 * 有了 data 就表示 3D 島已經載好，回來時直接顯示 3D，不用先閃一下插畫。
 */
export const islandMemory: {
  data: IslandData | null;
  anchors: Anchors | null;
  view: View | null;
  selected: BuildingId | null;
  night: boolean;
} = { data: null, anchors: null, view: null, selected: null, night: false };
