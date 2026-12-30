import { type Object3D, Quaternion, Vector3 } from 'three';

/** 一隻手或一隻腳：上臂、前臂、手掌（大腿、小腿、腳掌） */
export type Bones = readonly [Object3D, Object3D, Object3D];

/** 骨頭在世界座標裡多轉 q */
export function turn(bone: Object3D, q: Quaternion): void {
  const parent = bone.parent!.getWorldQuaternion(new Quaternion());
  bone.quaternion.premultiply(parent).premultiply(q).premultiply(parent.invert());
  bone.updateMatrixWorld(true);
}

/** 兩節骨頭（上臂＋前臂、大腿＋小腿）伸到 goal；手肘、膝蓋照原本彎的方向彎，太遠就伸直 */
export function reach([upper, lower, end]: Bones, goal: Vector3): void {
  const at = (o: Object3D) => o.getWorldPosition(new Vector3());
  const a = at(upper);
  const b = at(lower);
  const c = at(end);
  const l1 = a.distanceTo(b);
  const l2 = b.distanceTo(c);
  const dir = goal.clone().sub(a);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.98);
  dir.normalize();
  const bend = b.clone().sub(a);
  bend.addScaledVector(dir, -bend.dot(dir)).normalize();
  const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const joint = dir
    .clone()
    .multiplyScalar(cos)
    .addScaledVector(bend, Math.sqrt(1 - cos * cos));
  const arc = (from: Vector3, to: Vector3) =>
    new Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
  turn(upper, arc(b.clone().sub(a), joint));
  const knee = at(lower);
  turn(lower, arc(at(end).sub(knee), a.addScaledVector(dir, d).sub(knee)));
}
