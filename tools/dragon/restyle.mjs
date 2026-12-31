/**
 * 奧古斯都的造型：讀原本的龍（dragon-original.glb，六夏專案交接的檔案），染金、練壯翅膀的手臂、改蹲著的姿勢，
 * 寫出 public/models/sigiroll/dragon.glb。骨架、零件名稱、動作名稱都不變，其他動作一格都不動。
 *
 * 用法見 README.md。
 */
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const SOURCE = path('dragon-original.glb');
const TARGET = path('../../public/models/sigiroll/dragon.glb');

// ---- 顏色（線性） ----
const GOLD = [0.5, 0.29, 0.05];
/** 脊椎那排刺：比暗金亮一點點 */
const SPIKE = GOLD.map((v) => v * 1.05);
/** 爪子、翅膀鉤爪：原本的骨頭色混進幾成金 */
const CLAW = 0.75;
/** 長角：從 head 骨頭的 z 多少開始變金、再過多長全金 */
const HORN = { from: 0.45, over: 0.9 };

// ---- 肌肉：翅膀手臂沿著骨頭（0 是關節、1 是下一個關節）粗幾倍 ----
const UPPER = [
  [0, 1.05],
  [0.45, 1.7],
  [0.8, 1.35],
  [1, 1.25],
];
const FORE = [
  [0, 1.25],
  [0.3, 1.7],
  [0.7, 1.25],
  [1, 1.05],
];
/** 肩膀：身體表面離翅膀關節多近的地方往外鼓、最多鼓幾公尺 */
const SHOULDER = { reach: 1.3, out: 0.15 };

// ---- 蹲著的姿勢（世界軸，度；左右對稱的寫左邊，右邊反過來） ----
const POSE = {
  spine: [-5, 0, 0],
  chest: [-5, 0, 0],
  neck2: [0, 7, 0],
  neck3: [0, 7, 0],
  neck4: [0, 7, 0],
  neck5: [-6, 0, 0],
  head: [-10, 7, 0],
};
const WINGS = { wing_arm: 6, wing_fore: 4, wing_f1a: 16, wing_f2a: 11, wing_f3a: 6 };

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(SOURCE);
await doc.transform(dequantize());
const root = doc.getRoot();
const node = root.listNodes().find((n) => n.getSkin());

restyle(node);
squat(root.listAnimations().find((a) => a.getName() === 'perch'));

await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(TARGET, doc);
console.log('寫好了', TARGET);

/** 染金、練壯：一個零件一個零件認（刺、角、爪子都是獨立的小零件） */
function restyle(node) {
  const skin = node.getSkin();
  const names = skin.listJoints().map((j) => j.getName());
  const toBone = names.map((_, i) =>
    new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, [])),
  );
  const joint = (name) => new Vector3().applyMatrix4(toBone[names.indexOf(name)].clone().invert());
  const prim = node
    .getMesh()
    .listPrimitives()
    .find((p) => p.getAttribute('COLOR_0'));
  const [P, N, C, J, W] = ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].map((s) =>
    prim.getAttribute(s),
  );
  // 頂點是縮小過的座標：1 公尺是幾格
  const metre = 1 / new Vector3().setFromMatrixScale(toBone[0]).x;
  const at = (i) => new Vector3().fromArray(P.getElement(i, []));
  const boneOf = (i) => {
    const w = W.getElement(i, []);
    return names[J.getElement(i, [])[w.indexOf(Math.max(...w))]];
  };
  const paint = (i, rgb, k = 1) => {
    const c = C.getElement(i, []);
    rgb.forEach((v, a) => (c[a] = MathUtils.lerp(c[a], v, k)));
    C.setElement(i, c);
  };

  const count = { spike: 0, horn: 0, claw: 0, arm: 0 };
  for (const part of partsOf(P, prim.getIndices().getArray())) {
    const bones = part.verts.map(boneOf);
    const on = (re) => bones.filter((b) => re.test(b)).length > bones.length / 2;
    const [r] = C.getElement(part.verts[0], []);
    const bony = r > 0.7; // 骨頭色：角、牙、爪子
    if (part.tris === 6 && r < 0.03 && !on(/^jaw$/)) {
      // 下巴那幾根留黑的，不然看起來像鬍子
      count.spike++;
      for (const i of part.verts) paint(i, SPIKE);
    } else if (bony && on(/^head$/) && part.tris > 60) {
      count.horn++;
      for (const i of part.verts) {
        const { z } = at(i).applyMatrix4(toBone[names.indexOf('head')]);
        paint(i, GOLD, MathUtils.clamp((z - HORN.from) / HORN.over, 0, 1));
      }
    } else if (bony && on(/^(hand|foot|shin|wing)_/)) {
      count.claw++;
      for (const i of part.verts) paint(i, GOLD, CLAW);
    } else if (part.tris === 76 && on(/^wing_/)) {
      count.arm++;
      for (const i of part.verts) flex(i);
    } else if (on(/^(chest|spine|hips|neck|tail)/) && part.tris > 1000) {
      for (const i of part.verts) broaden(i);
    }
  }
  console.log(count);

  /** 沿著翅膀的骨頭把手臂撐粗 */
  function flex(i) {
    const p = at(i);
    const s = boneOf(i).slice(-1);
    const [a, b, c] = ['wing_arm_', 'wing_fore_', 'wing_f1a_'].map((n) => joint(n + s));
    const near = [
      [a, b, UPPER],
      [b, c, FORE],
    ].map(([from, to, girth]) => {
      const dir = to.clone().sub(from);
      const t = MathUtils.clamp(p.clone().sub(from).dot(dir) / dir.lengthSq(), 0, 1);
      const axis = from.clone().addScaledVector(dir, t);
      return { axis, d: axis.distanceTo(p), k: curve(girth, t) };
    });
    const { axis, k } = near[0].d < near[1].d ? near[0] : near[1];
    P.setElement(i, axis.add(p.sub(axis).multiplyScalar(k)).toArray());
  }

  /** 肩膀和上胸往外鼓，跟變粗的手臂接順 */
  function broaden(i) {
    const p = at(i);
    const d = Math.min(...['l', 'r'].map((s) => joint('wing_arm_' + s).distanceTo(p))) / metre;
    const k = 1 - MathUtils.smoothstep(d, 0, SHOULDER.reach);
    if (k <= 0) return;
    const n = new Vector3().fromArray(N.getElement(i, []));
    P.setElement(i, p.addScaledVector(n, k * SHOULDER.out * metre).toArray());
  }
}

/** 接在一起的三角形是同一個零件（位置一樣的頂點算同一點） */
function partsOf(P, index) {
  const seen = new Map();
  const id = Array.from({ length: P.getCount() }, (_, i) => {
    const key = P.getElement(i, []).join();
    return seen.get(key) ?? (seen.set(key, seen.size), seen.size - 1);
  });
  const up = Array.from({ length: seen.size }, (_, i) => i);
  const find = (a) => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  for (let i = 0; i < index.length; i += 3) {
    up[find(id[index[i]])] = find(id[index[i + 1]]);
    up[find(id[index[i + 1]])] = find(id[index[i + 2]]);
  }
  const parts = new Map();
  index.forEach((v, i) => {
    const key = find(id[v]);
    if (!parts.has(key)) parts.set(key, { corners: 0, verts: new Set() });
    parts.get(key).corners++;
    parts.get(key).verts.add(v);
  });
  return [...parts.values()].map((p) => ({ tris: p.corners / 3, verts: [...p.verts] }));
}

/** 折線：[[位置, 值], …]，中間平滑 */
function curve(stops, t) {
  const i = Math.max(
    1,
    stops.findIndex(([x]) => x >= t),
  );
  const [[x0, y0], [x1, y1]] = [stops[i - 1], stops[i]];
  return MathUtils.lerp(y0, y1, MathUtils.smoothstep(t, x0, x1));
}

/** 蹲著的姿勢：挺胸、抬下巴、翅膀張開一點。每根骨頭在原本的世界方向上再轉一點 */
function squat(clip) {
  const turn = { ...POSE };
  for (const [name, deg] of Object.entries(WINGS)) {
    turn[name + '_l'] = [0, 0, -deg];
    turn[name + '_r'] = [0, 0, deg];
  }
  const channel = new Map();
  for (const c of clip.listChannels())
    if (c.getTargetPath() === 'rotation') channel.set(c.getTargetNode(), c.getSampler());
  /** 第一格時，這根骨頭在世界裡朝哪邊 */
  const world = (n) => {
    const q = new Quaternion().fromArray(
      channel.get(n)?.getOutput().getElement(0, []) ?? n.getRotation(),
    );
    const parent = n.getParentNode();
    return parent ? world(parent).multiply(q) : q;
  };
  const edits = [...channel].flatMap(([n, sampler]) => {
    const deg = turn[n.getName()];
    if (!deg) return [];
    const parent = world(n.getParentNode());
    const add = new Quaternion().setFromEuler(new Euler(...deg.map(MathUtils.degToRad)));
    return [[sampler, parent.clone().invert().multiply(add).multiply(parent)]]; // 換到父骨頭的座標
  });
  if (edits.length !== Object.keys(turn).length) throw new Error('有骨頭沒找到');
  for (const [sampler, add] of edits) {
    const out = sampler.getOutput().clone(); // 別的動作可能共用同一份
    for (let k = 0; k < out.getCount(); k++) {
      const q = new Quaternion().fromArray(out.getElement(k, []));
      out.setElement(k, add.clone().multiply(q).toArray());
    }
    sampler.setOutput(out);
  }
}
