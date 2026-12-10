/**
 * 出海騎車可以去的島。每座島的模型和路網由 tools/blender/build_ride.py 產生：
 * /models/ride/<島>.glb、/models/ride/<島>.json。名稱在字典的 ride.islands。
 */
export const RIDE_ISLANDS = ['fuji'] as const;

export type RideIsland = (typeof RIDE_ISLANDS)[number];

export const isRideIsland = (s: string | undefined): s is RideIsland =>
  (RIDE_ISLANDS as readonly string[]).includes(s ?? '');
