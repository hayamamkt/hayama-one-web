import type { BuildingId } from '../../core/site/island';
import type { Anchors, IslandData, View } from './three/island-scene';

/**
 * 換頁離開首頁再回來時，要記得的事。3D 場景本身留在 three/island-3d.ts 裡不拆掉，
 * 這裡只放首頁一打開就要用的狀態（不能 import three，首頁的主程式才不會變胖）：
 * ready() 是 true 就表示 3D 島已經載好、畫布也還在，回來時直接顯示 3D，不用先擋著載入畫面。
 */
export const islandMemory: {
  data: IslandData | null;
  anchors: Anchors | null;
  view: View | null;
  selected: BuildingId | null;
  /** 留著的場景還能用嗎（手機可能趁不在的時候收走畫布）；沒有留著是 null */
  alive: (() => boolean) | null;
  ready: () => boolean;
  /** 拆掉留著的場景，把記憶體讓出來（正在畫的不能拆，由 island-3d.ts 判斷） */
  drop: () => void;
} = {
  data: null,
  anchors: null,
  view: null,
  selected: null,
  alive: null,
  ready: () => !!islandMemory.data && !!islandMemory.alive?.(),
  drop: () => {},
};
