import { Box3, Mesh, type Object3D, type PerspectiveCamera, Raycaster, Vector3 } from 'three';
import type { Subject, SubjectKind } from '../../../core/site/photo-score';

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
  /** 這個東西自己的物件（射線打到自己不算被擋住）；只有外框的（景點）就沒有 */
  self?: Object3D;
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
    // 投影到照片上框起來：有自己物件的（史萊姆、寶箱怪）用網格上的點，貼著外形；
    // 只有外框的（景點）用外框的八個角。圓圓的東西用外框的角會框得太大，靠近照片邊就被誤判成切掉
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    let behind = false;
    for (const q of outline(c)) {
      const p = toPhoto(q);
      if (p.behind) behind = true;
      u0 = Math.min(u0, p.u);
      u1 = Math.max(u1, p.u);
      v0 = Math.min(v0, p.v);
      v1 = Math.max(v1, p.v);
    }
    // 有一角跑到鏡頭後面：東西貼在臉上，當作塞滿整張照片又被切掉一大半
    if (behind) [u0, u1, v0, v1] = [-1, 2, -1, 2];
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
      cut: 1 - clipped / full,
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
      .find((h) => !owns(c.self, h.object));
    // 打到的東西比目標前面一大截才算擋住（景點只有外框，打到建築本身會在外框裡面）
    if (!hit || hit.distance > dist - radius * 0.8) clear++;
  }
  return shot ? clear / shot : 1;
}

/** 最多取幾個網格上的點（夠框出外形就好） */
const OUTLINE_POINTS = 240;

/** 東西在世界座標的輪廓點：有物件就取看得見的網格頂點，沒有就用外框的八個角 */
function outline(c: Candidate): Vector3[] {
  const points: Vector3[] = [];
  if (c.self) {
    c.self.updateWorldMatrix(true, true);
    const meshes: Mesh[] = [];
    c.self.traverseVisible((o) => {
      if (o instanceof Mesh && o.geometry.attributes['position']) meshes.push(o);
    });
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
