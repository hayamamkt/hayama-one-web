import type { BuildingId } from '../../core/site/island';

/** 島的照片上，每棟建築的標籤在哪（相對照片的百分比）。由 tools/art/island-still.mjs 產生，請不要手改 */
export const STILL_PINS: Record<'wide' | 'tall', Record<BuildingId, { x: number; y: number }>> = {
  wide: {
    breakout: { x: 36.71, y: 33.76 },
    sigiroll: { x: 59.94, y: 28.62 },
    lot: { x: 65.64, y: 55.61 },
    blog: { x: 31.02, y: 65.27 },
    ninmei: { x: 65.28, y: 67.19 },
    news: { x: 34.22, y: 74.94 },
    works: { x: 53.52, y: 36.56 },
    shop: { x: 30, y: 85 },
    rental: { x: 26, y: 86 },
    boat: { x: 30.16, y: 92.85 },
  },
  tall: {
    breakout: { x: 19.46, y: 45.34 },
    sigiroll: { x: 72.71, y: 41.73 },
    lot: { x: 85.43, y: 60.97 },
    blog: { x: 8.04, y: 67.55 },
    ninmei: { x: 83.96, y: 68.94 },
    news: { x: 15.39, y: 74.1 },
    works: { x: 58.11, y: 47.33 },
    shop: { x: 7, y: 80 },
    rental: { x: 4, y: 81 },
    boat: { x: 7.62, y: 85.6 },
  },
};
