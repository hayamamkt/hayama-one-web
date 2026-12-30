import { CHARMS } from '../three/charm-models';
import { CHARM_SLOTS, type RackPlate } from '../three/charm-rack';

const NAMES = ['YAM', 'CAT', 'B4N', 'ZOE', 'K9K', 'SUN', 'PIG', '777', 'TOM', 'LUV', 'OWL', 'MIA'];
const PER_PLATE = CHARM_SLOTS / NAMES.length;

/** 試做用的假牌子：一共掛 n 個吊飾，一種接一種，每排錯開；掛滿就是 12 塊 */
export function samplePlates(n: number): RackPlate[] {
  return NAMES.slice(0, Math.ceil(n / PER_PLATE)).map((initials, p) => ({
    initials,
    seconds: 83.4 + p * 11.7,
    charms: [0, 1, 2]
      .map((k) => p * PER_PLATE + k)
      .filter((i) => i < n)
      .map((i) => CHARMS[(i + 2 * Math.floor(i / 12)) % CHARMS.length].id),
  }));
}
