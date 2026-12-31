import { BoxGeometry, Group, Mesh, type Object3D } from 'three';
import type { BuildingId } from '../../../core/site/island';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadMob } from '../../../shared/three/mob-loader';
import { buildRack, RACK_AT, RACK_FACING } from './charm-rack';
import type { DiceStall } from './dice-stall';
import { HOME_SHOP, SHOP_SIZE } from './koko-spot';
import { dress } from './koko-stall';
import { loadRentalBikes } from './rental-bikes';

/**
 * 首頁那座島上的小舖、出租腳踏車、吊飾架和骰子攤：只是擺著好看（空架子、摳摳站著不動、不掛樣品、不點燈），
 * 會動的版本在騎車頁（koko-stall.ts、charm-rack.ts）。
 * 小舖和出租腳踏車點得到（pickBox）；骰子攤 dice 由場景自己蓋（牌子要跟著語言換），沒有廣場就沒有。
 */
export async function loadPierDecor(dice: DiceStall | null): Promise<Object3D[]> {
  const [shop, koko, bikes] = await Promise.all([
    new GLTFLoader().loadAsync('/models/koko_shop.glb').then((g) => g.scene),
    loadMob('koko'),
    loadRentalBikes(),
  ]);
  const spot = shop.getObjectByName('KokoSpot');
  if (spot) {
    koko.position.copy(spot.position);
    koko.scale.copy(spot.scale);
  }
  dress(koko);
  const stall = new Group();
  stall.position.copy(HOME_SHOP.at);
  stall.rotation.y = HOME_SHOP.facing;
  stall.scale.setScalar(SHOP_SIZE);
  stall.add(shop, koko, pickBox('shop', [3.2, 3.6, 2.6]));
  bikes.add(pickBox('rental', [4, 1.6, 5]));

  const rack = buildRack();
  rack.position.copy(RACK_AT);
  rack.rotation.y = RACK_FACING;

  const all: Object3D[] = [stall, rack, bikes];
  for (const o of all)
    o.traverse((m) => {
      if (m instanceof Mesh) m.castShadow = m.receiveShadow = true;
    });
  if (dice) all.push(dice.root);
  return all;
}

/** 點得到的範圍：看不見的盒子，點車架中間的空隙也算。building 寫在 userData，跟島模型裡的建築一樣 */
export const PICK_BOX = 'pick_box';

function pickBox(id: BuildingId, [w, h, d]: readonly [number, number, number]): Mesh {
  const box = new Mesh(new BoxGeometry(w, h, d).translate(0, h / 2, 0));
  box.name = PICK_BOX;
  box.visible = false;
  box.userData['building'] = id;
  return box;
}
