import { Group, Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import type { FishRiver } from '../../../../shared/three/river-fish';
import type { RideData, RoadNet } from '../road';
import { findBark, findHomes, type Home, plantTops, treeRoots } from './bug-homes';
import { BugModels } from './bug-models';
import { Bees, Butterflies, Dragonflies } from './day-bugs';
import { Beetle, Fireflies } from './night-bugs';
import type { BugCandidate, Swarm, Visitor } from './swarm';

/**
 * 可以拍的蟲：白天有蝴蝶、蜜蜂、蜻蜓，晚上有螢火蟲、獨角仙。
 * 每一種只養一群，跟著騎的人搬到最近的家（swarm.ts）；騎太快會把牠們嚇跑，要慢慢靠近、停下來拍。
 * 不打燈也不投影：螢火蟲的光只是一片發亮的貼圖，著色器跟著整座島一起編好，不會騎到一半頓一下。
 */
export class Bugs {
  readonly root = new Group();
  private readonly models = new BugModels();
  private readonly swarms: Swarm[] = [];
  private readonly bees: Bees;

  /** rand 決定獨角仙今晚趴哪一棵樹 */
  constructor(
    net: RoadNet,
    island: Object3D,
    plants: Object3D,
    { fish: river = [], lamps }: Pick<RideData, 'fish' | 'lamps'>,
    rand: () => number = Math.random,
  ) {
    const { models } = this;
    this.bees = new Bees(
      findHomes(sunflowerHeads(island, plants), net, {
        road: [0, 6.5],
        gap: 9,
        around: 4.5,
        max: 12,
      }),
      models,
    );
    this.swarms.push(
      new Butterflies(
        findHomes(plantTops(plants, /Flowers/), net, {
          road: [1.8, 4.5],
          gap: 18,
          around: 3,
          max: 24,
        }),
        models,
      ),
      this.bees,
      new Dragonflies(riverPerches(island, plants, net, river), models),
      new Fireflies([...riverside(net, river), ...underTrees(plants, net)], models),
    );
    const bark = findBark(plants, net, lamps, new Raycaster(), rand);
    if (bark) this.swarms.push(new Beetle(bark, models));
    this.root.add(...this.swarms.map((s) => s.root));
  }

  /** still 是減少動態效果 */
  update(dt: number, who: Visitor, night: boolean, still: boolean): void {
    for (const s of this.swarms) s.update(dt, who, night, still);
  }

  candidates(): BugCandidate[] {
    return this.swarms.flatMap((s) => s.candidates());
  }

  /** 按了快門：蜜蜂可能不高興 */
  snapped(eye: Vector3): void {
    this.bees.snapped(eye);
  }

  dispose(): void {
    this.models.dispose();
  }
}

/** 每一朵向日葵的花盤：本島一朵一個物件，向日葵島的花田跟其他植物一起（一樣的材質名字） */
function sunflowerHeads(island: Object3D, plants: Object3D): Vector3[] {
  const heads = plantTops(plants, /^sunflower_petal$/);
  island.updateWorldMatrix(false, true);
  island.traverse((o) => {
    if (/^sunflower_f?\d+_head$/.test(o.name)) heads.push(o.getWorldPosition(new Vector3()));
  });
  return heads;
}

/** 蜻蜓停的地方：橋的扶手，或離水最近的草、花、石頭。至少要有三個地方可以換 */
function riverPerches(island: Object3D, plants: Object3D, net: RoadNet, river: FishRiver): Home[] {
  const banks = plantTops(plants, /Flowers|Grass|^r_(?:A39E95|B9B4AA)/).filter((p) =>
    river.some(
      ([x, y, z, half]) =>
        Math.hypot(p.x - x, p.z - z) < half + BANK && p.y - y > 0.3 && p.y - y < 2.2,
    ),
  );
  const rule = { road: [0, 7], gap: 9, around: 5, max: 6 } as const;
  return [...findHomes(handrails(island), net, rule), ...findHomes(banks, net, rule)].filter(
    (h) => h.perches.length >= 3,
  );
}

/** 離水多近的草算河邊（河兩岸這麼寬本來就沒種東西） */
const BANK = 3.8;
/** 橋的扶手用的木頭顏色（Blender 裡的材質名字） */
const RAIL = /^r_A47A4A/;

/** 橋的扶手：每公尺挑最高的一點 */
function handrails(island: Object3D): Vector3[] {
  const tops = new Map<string, Vector3>();
  island.updateWorldMatrix(false, true);
  const climb = (mesh: Object3D) => {
    if (!(mesh instanceof Mesh) || !RAIL.test((mesh.material as { name: string }).name)) return;
    const pos = mesh.geometry.attributes['position']!;
    for (let i = 0; i < pos.count; i++) {
      const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const cell = `${Math.round(p.x)},${Math.round(p.z)}`;
      if (p.y > (tops.get(cell)?.y ?? -Infinity)) tops.set(cell, p);
    }
  };
  for (const o of island.children) if (/^thing_bridge/.test(o.name)) o.traverse(climb);
  return [...tops.values()];
}

/** 河面上：離路近的那幾段 */
function riverside(net: RoadNet, river: FishRiver): Home[] {
  const water = river.map(([x, y, z]) => new Vector3(x, y, z));
  return findHomes(water, net, { road: [0, 7], gap: 12, around: 1, max: 6 });
}

/** 樹下：樹幹旁邊 */
function underTrees(plants: Object3D, net: RoadNet): Home[] {
  const roots = treeRoots(plants).map((t) => t.at);
  return findHomes(roots, net, { road: [2.5, 5.5], gap: 20, around: 6, max: 14 }).map((h) => {
    const { edge, s } = net.locate(h.at.x, h.at.z);
    return { ...h, at: h.at.clone().setY(Math.max(h.at.y, edge.at(s)[1])) }; // 樹根比路低的話，飛到路的高度
  });
}
