/**
 * 離開騎車頁時留著的場景（three/ride-3d.ts）的門牌：騎車頁一打開就知道能不能直接接上，不用先秀載入畫面。
 * 這裡不能 import three，首頁和騎車頁的主程式才不會變胖
 */
interface Kept {
  key: string;
  /** 畫布還在嗎（手機可能趁不在的時候收走） */
  alive: () => boolean;
  drop: () => void;
}

let kept: Kept | null = null;

export const rideMemory = {
  /** 同一座島、同樣的史萊姆多寡，才接得上 */
  key: (island: string, slimeRush: boolean): string => `${island}:${slimeRush}`,
  has: (key: string): boolean => kept?.key === key && kept.alive(),
  keep(scene: Kept): void {
    kept = scene;
  },
  /** 拆掉留著的場景，把記憶體讓出來 */
  drop(): void {
    const old = kept;
    kept = null;
    old?.drop();
  },
};
