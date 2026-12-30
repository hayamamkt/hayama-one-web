import { Group, Mesh, type Object3D, type Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadMob } from '../../../shared/three/mob-loader';
import { buildRack, RACK_AT, RACK_FACING } from './charm-rack';
import { DiceStall } from './dice-stall';
import { SHOP_AT, SHOP_FACING, SHOP_SIZE } from './koko-spot';
import { dress } from './koko-stall';

/**
 * 首頁那座島上的小舖、吊飾架和骰子攤：只是擺著好看（空架子、摳摳站著不動、不掛樣品、不點燈），
 * 會動的版本在騎車頁（koko-stall.ts、charm-rack.ts）。
 * plaza 是骰子廣場的中心（鋪面的高度），words 是骰子攤牌子上的字。
 */
export async function loadPierDecor(
  plaza: Vector3 | null,
  words: readonly string[],
): Promise<Object3D[]> {
  const [shop, koko] = await Promise.all([
    new GLTFLoader().loadAsync('/models/koko_shop.glb').then((g) => g.scene),
    loadMob('koko'),
  ]);
  const spot = shop.getObjectByName('KokoSpot');
  if (spot) {
    koko.position.copy(spot.position);
    koko.scale.copy(spot.scale);
  }
  dress(koko);
  const stall = new Group();
  stall.position.copy(SHOP_AT);
  stall.rotation.y = SHOP_FACING;
  stall.scale.setScalar(SHOP_SIZE);
  stall.add(shop, koko);

  const rack = buildRack();
  rack.position.copy(RACK_AT);
  rack.rotation.y = RACK_FACING;

  const all: Object3D[] = [stall, rack];
  for (const o of all)
    o.traverse((m) => {
      if (m instanceof Mesh) m.castShadow = m.receiveShadow = true;
    });
  if (plaza) all.push(new DiceStall(plaza, words).root);
  return all;
}
