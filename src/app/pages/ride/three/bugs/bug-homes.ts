import {
  type BufferGeometry,
  InstancedMesh,
  Matrix4,
  type Object3D,
  type Raycaster,
  Vector3,
} from 'three';
import type { RoadNet } from '../road';

/**
 * 蟲住在哪裡：從島上現成的花、草、向日葵、河、樹幹挑，不另外種東西，也不動原本的植物。
 * 騎的人只能停在路上拍，所以只挑離路近的地方。
 */
export interface Home {
  at: Vector3;
  /** 可以停的地方（花頂、草尖、樹皮） */
  perches: Vector3[];
}

/**
 * 每一株植物一個點：place 決定是模型上的哪一點（頂端、樹根）。materials 是材質名字；
 * 廣場清掉的（縮成 0）不算。模型壓縮過，原點不在植物底下，不能直接拿實例的位置用
 */
function eachPlant(
  plants: Object3D,
  materials: RegExp,
  place: (geometry: BufferGeometry) => Vector3,
): { mesh: InstancedMesh; index: number; at: Vector3 }[] {
  const found: { mesh: InstancedMesh; index: number; at: Vector3 }[] = [];
  const local = new Matrix4();
  const world = new Matrix4();
  plants.updateWorldMatrix(false, true);
  plants.traverse((mesh) => {
    if (!(mesh instanceof InstancedMesh)) return;
    if (!materials.test((mesh.material as { name: string }).name)) return;
    const point = place(mesh.geometry);
    for (let index = 0; index < mesh.count; index++) {
      mesh.getMatrixAt(index, local);
      world.multiplyMatrices(mesh.matrixWorld, local);
      if (world.getMaxScaleOnAxis() < 1e-9) continue;
      found.push({ mesh, index, at: point.clone().applyMatrix4(world) });
    }
  });
  return found;
}

/** 植物頂端的位置（花、草、石頭） */
export function plantTops(plants: Object3D, materials: RegExp): Vector3[] {
  return eachPlant(plants, materials, (geometry) => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    return new Vector3((min.x + max.x) / 2, min.y + (max.y - min.y) * 0.92, (min.z + max.z) / 2);
  }).map((p) => p.at);
}

/** 樹根的位置：樹幹最底下那一圈的中心 */
export const treeRoots = (plants: Object3D) => eachPlant(plants, BARK, trunkFoot);

function trunkFoot(geometry: BufferGeometry): Vector3 {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const low = min.y + (max.y - min.y) * 0.12;
  const pos = geometry.attributes['position']!;
  const sum = new Vector3();
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > low) continue;
    sum.x += pos.getX(i);
    sum.z += pos.getZ(i);
    n++;
  }
  return sum.divideScalar(n || 1).setY(min.y);
}

/** 挑家的條件：離路多近（公尺）、家跟家隔多遠、多近的點算同一個家、最多幾個 */
export interface HomeRule {
  road: readonly [number, number];
  gap: number;
  around: number;
  max: number;
}

const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

/** 從一堆點裡挑家：離路近的、旁邊最熱鬧的先挑，彼此隔開 */
export function findHomes(points: readonly Vector3[], net: RoadNet, rule: HomeRule): Home[] {
  const [lo, hi] = rule.road;
  const near = points
    .filter((p) => {
      const { d } = net.locate(p.x, p.z);
      return d >= lo && d <= hi;
    })
    .map((at) => ({ at, perches: points.filter((p) => flat(p, at) < rule.around) }))
    .sort((a, b) => b.perches.length - a.perches.length);
  const homes: Home[] = [];
  for (const home of near) {
    if (homes.length === rule.max) break;
    if (homes.every((h) => flat(h.at, home.at) >= rule.gap)) homes.push(home);
  }
  return homes;
}

/** 新的家要比現在的近這麼多才搬（免得在兩個家中間跳來跳去） */
const NEARER = 6;

/** 離騎的人最近的家；太遠就沒有。還住得好好的就先不搬 */
export function nearestHome(
  homes: readonly Home[],
  now: Home | null,
  who: Vector3,
  range: number,
): Home | null {
  let best: Home | null = null;
  let least = range;
  for (const h of homes) {
    const d = flat(h.at, who);
    if (d < least) {
      best = h;
      least = d;
    }
  }
  if (!now || now === best) return best;
  const d = flat(now.at, who);
  return d < range && (!best || d < least + NEARER) ? now : best;
}

/** 樹幹上的一個點：貼著樹皮，normal 朝外 */
export interface BarkSpot extends Home {
  normal: Vector3;
}

const BARK = /_(?:Maple|Normal|Birch)Tree_Bark$/;
/** 路邊的人眼睛多高、獨角仙趴在比路面高多少的地方 */
const EYE = 1.5;
const CLIMB = 1.7;
/** 離路燈多近才照得到（獨角仙本來就愛往燈光飛） */
const LAMP_NEAR = 9;

/**
 * 獨角仙趴的樹：路燈旁邊、從路上看得到樹皮的樹裡，照 rand 的順序找到第一棵。
 * 每棵只打一條射線，只看植物有沒有擋到（地形的三角形太多），最多試 tries 棵
 */
export function findBark(
  plants: Object3D,
  net: RoadNet,
  lamps: readonly (readonly number[])[],
  ray: Raycaster,
  rand: () => number,
  tries = 14,
): BarkSpot | null {
  const trees = treeRoots(plants).flatMap(({ mesh, index, at }) => {
    const { edge, s, d } = net.locate(at.x, at.z);
    const road = new Vector3(...edge.at(s));
    const bright = lamps.some(([x, , z]) => Math.hypot(x! - at.x, z! - at.z) < LAMP_NEAR);
    const seen = bright && d > 2 && d < 5.5 && Math.abs(at.y - road.y) < 1;
    return seen ? [{ mesh, index, at, road }] : [];
  });
  const world = new Matrix4();
  for (let i = 0; i < tries && trees.length; i++) {
    const { mesh, index, at, road } = trees.splice(Math.floor(rand() * trees.length), 1)[0]!;
    const eye = road.clone().setY(road.y + EYE);
    ray.set(
      eye,
      at
        .setY(road.y + CLIMB)
        .sub(eye)
        .normalize(),
    );
    ray.far = 8;
    const hit = ray.intersectObject(plants, true).find((h) => h.object.visible);
    if (!hit?.face || hit.object !== mesh || hit.instanceId !== index) continue;
    mesh.getMatrixAt(index, world);
    const normal = hit.face.normal.clone().transformDirection(world.premultiply(mesh.matrixWorld));
    if (normal.dot(ray.ray.direction) > 0) normal.negate();
    return { at: hit.point, perches: [hit.point], normal };
  }
  return null;
}
