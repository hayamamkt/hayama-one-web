import {
  Box3,
  MathUtils,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import type { Scenery, Subject, SubjectKind } from '../../../core/site/photo-score';

/**
 * 按快門那一刻量照片：場景裡每個可能入鏡的東西（景點、史萊姆、寶箱），
 * 投影到照片上佔多大、在哪、有沒有跑出照片、有沒有被樹或牆擋住。量完交給 photo-score.ts 打分數。
 *
 * 照片是從畫面正中間裁出來的一塊（3:2），crop 是那一塊佔整個畫面寬、高的比例。
 */
/** 照片的大小（3:2） */
export const PHOTO_W = 1200;
export const PHOTO_H = 800;

export interface Candidate {
  kind: SubjectKind;
  id?: string;
  /** 世界座標的外框 */
  box: Box3;
  /** 這個東西自己的物件（射線打到自己不算被擋住，也用來框出真正的外形）；沒有就只用外框 */
  parts?: readonly Object3D[];
}

/** 量擋住時，每個東西打幾條射線：中間一條、上下左右各一條 */
const SAMPLES: [number, number][] = [
  [0, 0],
  [-0.3, 0],
  [0.3, 0],
  [0, -0.3],
  [0, 0.3],
];
/** 投影出來的外框比東西本身大（方框套在圓圓的東西外面），面積打個折 */
const FILL = 0.7;
/** 太遠的東西不量（省射線，反正也小到看不見） */
const FAR = 220;

const ray = new Raycaster();
const v = new Vector3();
const center = new Vector3();
const size = new Vector3();
const right = new Vector3();
const up = new Vector3();

export function measure(
  camera: PerspectiveCamera,
  crop: { w: number; h: number },
  candidates: readonly Candidate[],
  occluders: readonly Object3D[],
): Subject[] {
  camera.updateMatrixWorld();
  const subjects: Subject[] = [];
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  const eye = camera.getWorldPosition(new Vector3());
  const toPhoto = (p: Vector3) => {
    v.copy(p).project(camera);
    return { u: (v.x / crop.w + 1) / 2, v: (1 - v.y / crop.h) / 2, behind: v.z > 1 };
  };

  for (const c of candidates) {
    c.box.getCenter(center);
    if (center.distanceTo(eye) > FAR) continue;
    if (toPhoto(center).behind) continue; // 在背後
    // 投影到照片上框起來：有自己物件的（建築、史萊姆、寶箱怪）用網格上的點，貼著外形；
    // 只有外框的用外框的八個角。圓圓的東西用外框的角會框得太大，靠近照片邊就被誤判成切掉
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    // 鏡頭後面的點投影出來會亂跳（左右上下顛倒），不拿來框；
    // 有一部分在背後（站在它旁邊或裡面拍別的方向），那部分當作被切掉
    const points = outline(c);
    let behind = 0;
    for (const q of points) {
      const p = toPhoto(q);
      if (p.behind) {
        behind++;
        continue;
      }
      u0 = Math.min(u0, p.u);
      u1 = Math.max(u1, p.u);
      v0 = Math.min(v0, p.v);
      v1 = Math.max(v1, p.v);
    }
    if (behind === points.length) continue;
    const full = (u1 - u0) * (v1 - v0);
    const cu0 = Math.max(0, u0),
      cu1 = Math.min(1, u1),
      cv0 = Math.max(0, v0),
      cv1 = Math.min(1, v1);
    if (cu1 <= cu0 || cv1 <= cv0 || full <= 0) continue; // 不在照片裡
    const clipped = (cu1 - cu0) * (cv1 - cv0);

    subjects.push({
      kind: c.kind,
      id: c.id,
      area: clipped * FILL,
      cut: Math.max(1 - clipped / full, behind / points.length),
      x: (cu0 + cu1) / 2,
      y: (cv0 + cv1) / 2,
      visible: visibility(c, eye, occluders, toPhoto),
    });
  }
  return subjects;
}

/** 從鏡頭往東西身上打幾條射線，算有幾條先打到別的東西（被擋住） */
function visibility(
  c: Candidate,
  eye: Vector3,
  occluders: readonly Object3D[],
  toPhoto: (p: Vector3) => { u: number; v: number; behind: boolean },
): number {
  c.box.getCenter(center);
  c.box.getSize(size);
  const radius = size.length() / 2;
  let shot = 0;
  let clear = 0;
  for (const [sx, sy] of SAMPLES) {
    const target = center
      .clone()
      .addScaledVector(right, sx * size.x)
      .addScaledVector(up, sy * size.y);
    const p = toPhoto(target);
    if (p.behind || p.u < 0 || p.u > 1 || p.v < 0 || p.v > 1) continue; // 照片外的不算
    shot++;
    const dist = target.distanceTo(eye);
    ray.set(eye, target.sub(eye).normalize());
    ray.far = dist;
    const hit = ray
      .intersectObjects(occluders as Object3D[], true)
      .find((h) => !c.parts?.some((p) => owns(p, h.object)));
    // 打到的東西比目標前面一大截才算擋住（景點只有外框，打到建築本身會在外框裡面）
    if (!hit || hit.distance > dist - radius * 0.8) clear++;
  }
  return shot ? clear / shot : 1;
}

/** 最多取幾個網格上的點（夠框出外形就好；建築的角要取得到，取多一點） */
const OUTLINE_POINTS = 2000;

/** 東西在世界座標的輪廓點：有物件就取看得見的網格頂點，沒有就用外框的八個角 */
function outline(c: Candidate): Vector3[] {
  const points: Vector3[] = [];
  if (c.parts?.length) {
    const meshes: Mesh[] = [];
    for (const part of c.parts) {
      part.updateWorldMatrix(true, true);
      part.traverseVisible((o) => {
        if (o instanceof Mesh && o.geometry.attributes['position']) meshes.push(o);
      });
    }
    const total = meshes.reduce((n, m) => n + m.geometry.attributes['position'].count, 0);
    const step = Math.max(1, Math.ceil(total / OUTLINE_POINTS));
    for (const m of meshes) {
      const pos = m.geometry.attributes['position'];
      for (let i = 0; i < pos.count; i += step)
        points.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    }
  }
  if (points.length) return points;
  for (let i = 0; i < 8; i++)
    points.push(
      new Vector3(
        i & 1 ? c.box.max.x : c.box.min.x,
        i & 2 ? c.box.max.y : c.box.min.y,
        i & 4 ? c.box.max.z : c.box.min.z,
      ),
    );
  return points;
}

function owns(root: Object3D | undefined, obj: Object3D): boolean {
  for (let o: Object3D | null = obj; o; o = o.parent) if (o === root) return true;
  return false;
}

// ---------------------------------------------------------------- 風景

/** 量風景要用的東西：地面（地形、路）、雲；樹 [x, y, z, 樹冠半徑]、花 [x, y, z, 幾朵]、路燈 [x, y, z] */
export interface Landscape {
  ground: readonly Object3D[];
  clouds: Object3D | null;
  trees: readonly (readonly number[])[];
  flowers: readonly (readonly number[])[];
  lamps: readonly (readonly number[])[];
}

/** 打射線的格子：橫、直各幾條（照片是直的就反過來） */
const GRID = [8, 6];
/** 射線打多遠（再遠就當作天空） */
const SKY_FAR = 900;
/** 多近的花、路燈才算拍到（再遠就小到看不見） */
const FLOWER_NEAR = 18;
const LAMP_NEAR = 14;
/** 多遠以內的樹算進樹林 */
const TREE_FAR = 90;
const SEA = new Plane(new Vector3(0, 1, 0), 0);

/**
 * 照片裡的風景：從照片上一格格打射線，看打到海、草地、雲，還是什麼都沒打到（天空）；
 * 樹、花、路燈太多太細，射線打不準，改用它們的位置投影到照片上數
 */
export function survey(
  camera: PerspectiveCamera,
  crop: { w: number; h: number },
  land: Landscape,
): Scenery {
  camera.updateMatrixWorld();
  const eye = camera.getWorldPosition(new Vector3());
  const [cols, rows] = crop.w >= crop.h ? GRID : [GRID[1], GRID[0]];
  const tally = { sea: 0, sky: 0, grass: 0, clouds: 0 };
  const targets = land.clouds ? [...land.ground, land.clouds] : [...land.ground];
  const ndc = new Vector2();
  const onSea = new Vector3();
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      ndc.set((((i + 0.5) / cols) * 2 - 1) * crop.w, (1 - ((j + 0.5) / rows) * 2) * crop.h);
      ray.setFromCamera(ndc, camera);
      ray.far = SKY_FAR;
      const hit = ray.intersectObjects(targets, true)[0];
      const sea = ray.ray.intersectPlane(SEA, onSea) ? onSea.distanceTo(eye) : Infinity;
      if (hit && land.clouds && owns(land.clouds, hit.object)) tally.clouds++;
      else if (sea < (hit?.distance ?? Infinity) && sea < SKY_FAR) tally.sea++;
      else if (!hit) tally.sky++;
      else if (isGrass(hit.object, hit.face?.a)) tally.grass++;
    }
  const n = cols * rows;

  // 投影到照片上（0～1）；在背後、照片外是 null
  const q = new Vector3();
  const inPhoto = (x: number, y: number, z: number) => {
    q.set(x, y, z).project(camera);
    const u = (q.x / crop.w + 1) / 2;
    const w = (1 - q.y / crop.h) / 2;
    return q.z < 1 && u >= 0 && u <= 1 && w >= 0 && w <= 1;
  };
  const halfH = Math.tan(MathUtils.degToRad(camera.getEffectiveFOV()) / 2) * crop.h; // 照片半高（距離 1 的地方）
  const aspect = (crop.w / crop.h) * camera.aspect; // 照片的寬高比
  let trees = 0;
  for (const [x, y, z, r] of land.trees) {
    const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    if (d > TREE_FAR || !inPhoto(x, y, z)) continue;
    const size = r / (d * halfH); // 樹冠半徑是照片半高的幾倍
    trees += (Math.PI * size * size) / (4 * aspect); // 樹冠圓佔照片面積的比例
  }
  let flowers = 0;
  for (const [x, y, z, count] of land.flowers) {
    if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) <= FLOWER_NEAR && inPhoto(x, y, z))
      flowers += count;
  }
  let lamps = 0;
  for (const [x, y, z] of land.lamps) {
    if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) <= LAMP_NEAR && inPhoto(x, y, z)) lamps++;
  }
  return {
    sea: tally.sea / n,
    sky: tally.sky / n,
    grass: tally.grass / n,
    clouds: tally.clouds / n,
    trees: Math.min(1, trees),
    flowers,
    lamps,
  };
}

/** 打到的地面是不是草地：地形的頂點顏色綠綠的（沙灘、泥土、路偏黃） */
function isGrass(obj: Object3D, vertex: number | undefined): boolean {
  if (!(obj instanceof Mesh) || vertex === undefined) return false;
  const color = obj.geometry.attributes['color'];
  if (!color) return false;
  return color.getY(vertex) > color.getX(vertex) * 1.2;
}
