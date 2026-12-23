import { Mesh, type Object3D } from 'three';
import type { SceneryTag } from './photo-facts';

/**
 * 拍照時認風景用的標籤：照蓋島時取的物件名字、材質名字，在物件上寫 userData.scenery，
 * 物件 ID 圖（photo-facts.ts）就知道照片裡哪一塊是樹、石頭、樓梯、路燈……
 *
 * 島（<島>.glb）：照最上層物件的名字認（地形、路、岩壁、建築、路燈、大樹）。
 * 骰子廣場（plaza）是一整塊，裡面的樓梯照材質的顏色認（階梯 #DCD5C6、兩邊的矮牆 #CFC6B4）。
 * 植物（<島>.plants.glb）：照材質名字認（Quaternius 的樹、花、草；海邊的石頭是兩種灰色）。
 * 海、雲是程式畫的，ride-scene.ts 自己標。
 *
 * 新加的東西想被認成某種風景：在 Blender 取名照下面的規則，或在這裡多加一行。
 */
const BY_NAME: [RegExp, SceneryTag][] = [
  [/^terrain$/, 'ground'],
  [/^(roads|runway)$/, 'road'],
  [/^(cliff|cave|cave_rocks|cave_steps|sea_stacks)$/, 'rocks'],
  [/^bigtree$/, 'trees'],
  [/^lamps$/, 'lamps'],
  [
    /^(bld_(?!bike$|boat$)|village$|lighthouse$|pagoda$|hut$|barn$|windmill$|spin_z_windmill$)/,
    'buildings',
  ],
];

/** 骰子廣場裡的樓梯：階梯和兩邊的矮牆 */
const STAIRS = /^r_(DCD5C6|CFC6B4)\b/;

/** 植物：照材質名字 */
const PLANTS: [RegExp, SceneryTag][] = [
  [/Flowers/, 'flowers'],
  [/Grass/, 'grass'],
  [/Leaves|Bark|Trunk/, 'trees'],
  [/^r_(A39E95|B9B4AA)\b/, 'rocks'],
];

/** 標島本身（<島>.glb 的根） */
export function tagIsland(root: Object3D): void {
  for (const obj of root.children) {
    const tag = BY_NAME.find(([name]) => name.test(obj.name))?.[1];
    if (tag) obj.userData['scenery'] = tag;
  }
  root.getObjectByName('plaza')?.traverse((o) => {
    if (o instanceof Mesh && materialNames(o).some((n) => STAIRS.test(n)))
      o.userData['scenery'] = 'stairs';
  });
}

/**
 * 標植物（<島>.plants.glb 的根）。沒認出來的植物當樹：
 * 其他島的植物是程式捏的，材質只有顏色，分不出樹和花（離島暫停營業中，之後再細分）
 */
export function tagPlants(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const names = materialNames(o);
    o.userData['scenery'] =
      PLANTS.find(([pattern]) => names.some((n) => pattern.test(n)))?.[1] ?? 'trees';
  });
}

function materialNames(mesh: Mesh): string[] {
  return (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => m.name);
}
