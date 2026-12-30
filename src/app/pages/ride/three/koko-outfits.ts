/**
 * 摳摳一天換一件背心：同一個模型，只換布料和滾邊（含鈕扣）的顏色，
 * 對應 koko.glb 裡名叫 Outfit、OutfitTrim 的材質。
 */
export interface KokoOutfit {
  readonly main: string;
  readonly trim: string;
}

/**
 * 彩虹七色，從星期日排到星期六，跟 Date.getDay() 一樣。
 * 紅色偏莓果，才不會跟鈴鐺的紅繩糊在一起；橙色比牠的毛亮很多；藍色偏寶藍、滾邊用黃的，不要像別人家的貓。
 */
export const KOKO_OUTFITS: readonly KokoOutfit[] = [
  { main: '#b348ff', trim: '#ffe066' }, // 日：紫
  { main: '#f5123f', trim: '#fff1d6' }, // 一：紅
  { main: '#ff8a00', trim: '#fff1d6' }, // 二：橙
  { main: '#ffdf1a', trim: '#ff7a3d' }, // 三：黃
  { main: '#22b84a', trim: '#fff2a8' }, // 四：綠
  { main: '#2a62ff', trim: '#ffd34d' }, // 五：藍
  { main: '#4c2be0', trim: '#ff9ad5' }, // 六：靛
];
