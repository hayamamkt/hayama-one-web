/**
 * 摳摳一天換一件背心：同一個模型，只換布料和滾邊（含鈕扣）的顏色，
 * 對應 koko.glb 裡名叫 Outfit、OutfitTrim 的材質。
 */
export interface KokoOutfit {
  readonly main: string;
  readonly trim: string;
}

/**
 * 從星期日排到星期六，跟 Date.getDay() 一樣。
 * 都要跟焦糖色的毛、紅色鈴鐺繩分得開，所以沒有橘色和紅色；也沒有藍色和藍綠色，配上圓鈴鐺會像別人家的貓。
 */
export const KOKO_OUTFITS: readonly KokoOutfit[] = [
  { main: '#d673ff', trim: '#ffffff' }, // 日：蘭花紫
  { main: '#ff4f9a', trim: '#ffe9f2' }, // 一：桃紅
  { main: '#ffd91f', trim: '#ff6fa5' }, // 二：檸檬黃
  { main: '#35b84b', trim: '#fff2a8' }, // 三：草綠
  { main: '#7a3fd0', trim: '#ffd34d' }, // 四：葡萄紫
  { main: '#b4e02a', trim: '#2f8f4e' }, // 五：萊姆綠
  { main: '#ffffff', trim: '#ff4f9a' }, // 六：亮白
];
