import { GOBLIN_OPEN } from './bone-store';
import type { Thing, View } from './photo-score';
import { HOME_ISLAND, RIDE_SPOTS, type RideIsland, type RideSpot } from './ride';

/**
 * 每座島拍得到什麼：評分系統認得出來、又真的在那座島上的東西。照片書的「拍到 n / 總數」照這裡數，
 * id 跟入鏡清單（photo-score.ts 的 cast）一樣。
 *
 * 島上加了新東西，補進下面的清單，總數就會跟著變；忘了補，sights.spec.ts 會提醒。
 */
export type Sight = RideSpot | Thing | View | 'slime' | 'chest' | 'mimic';

/** 每座島都有的 */
const EVERYWHERE: readonly Sight[] = [
  'slime',
  'slime_king',
  'rock_monster',
  'boat',
  'dock',
  'butterfly',
  'firefly',
  'sunset',
  'sunrise',
  'flowers',
  'rocks',
  'trees',
  'beach',
  'sea',
  'clouds',
  'road',
  'grass',
];

/** 跟著開關上島的（bone-store.ts） */
const GOBLIN: readonly Sight[] = ['goblin', 'bone_pile', 'burrow', 'bone_sacks'];

/** 本島才有的 */
const HOME: readonly Sight[] = [
  // 怪物
  'chest',
  'mimic',
  'treant',
  'robot',
  'sigiroll_dragon',
  'dragon_small',
  'dragon_big',
  'dragon_huge',
  'dragon_lost',
  // 小動物
  'fish',
  'koi',
  'bee',
  'dragonfly',
  'beetle',
  // 東西
  'bike',
  'sunflower',
  'sunflower_field',
  'bridge',
  'river',
  'deckchair',
  'parasol',
  'mimic_cave',
  'sigiroll_nest',
  'dice_fountain',
  'dice_stall',
  'koko_shop',
  'rental_bikes',
  'charm_rack',
  // 風景：離島沒有路燈
  'lamps',
  ...(GOBLIN_OPEN ? GOBLIN : []),
];

/** 離島才有的 */
const SEA: readonly Sight[] = ['koko_branch'];

/** 現在哪座島都沒有的：枯木、樓梯隨舊的島拆掉了；飛走的蝴蝶跟蝴蝶算同一種；還沒開放的 */
export const NOWHERE: readonly Sight[] = [
  'deadtree',
  'stairs',
  'butterfly_away',
  ...(GOBLIN_OPEN ? [] : GOBLIN),
];

/** 這座島拍得到的全部，景點排前面 */
export const sightsOf = (island: RideIsland): readonly Sight[] => [
  ...RIDE_SPOTS[island],
  ...EVERYWHERE,
  ...(island === HOME_ISLAND ? HOME : SEA),
];
