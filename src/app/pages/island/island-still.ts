import type { BuildingId } from '../../core/site/island';

/** 島的照片上，每棟建築的標籤在哪（相對照片的百分比）。由 tools/art/island-still.mjs 產生，請不要手改 */
export const STILL_PINS: Record<'wide' | 'tall', Record<BuildingId, { x: number; y: number }>> = {
  wide: {
    breakout: { x: 45.46, y: 33.76 },
    sigiroll: { x: 68.69, y: 28.62 },
    lot: { x: 74.39, y: 55.61 },
    blog: { x: 39.77, y: 65.27 },
    ninmei: { x: 74.03, y: 67.19 },
    news: { x: 42.97, y: 74.94 },
    works: { x: 62.27, y: 36.56 },
    shop: { x: 38.69, y: 86.45 },
    rental: { x: 34.76, y: 80.81 },
    boat: { x: 38.91, y: 92.85 },
  },
  tall: {
    breakout: { x: 28.07, y: 36.77 },
    sigiroll: { x: 81.33, y: 33.16 },
    lot: { x: 94.05, y: 52.4 },
    blog: { x: 16.66, y: 58.98 },
    ninmei: { x: 92.58, y: 60.37 },
    news: { x: 24, y: 65.53 },
    works: { x: 66.72, y: 38.76 },
    shop: { x: 15.26, y: 73.05 },
    rental: { x: 6.26, y: 69.44 },
    boat: { x: 16.24, y: 77.03 },
  },
};
