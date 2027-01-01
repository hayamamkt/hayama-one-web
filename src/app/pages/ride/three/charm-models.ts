import {
  AnimationMixer,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  type MeshStandardMaterial,
  type Object3D,
  Raycaster,
  SkinnedMesh,
  TorusGeometry,
  Vector3,
} from 'three';
import { sealedC } from '../../../core/site/koko';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 把島上的怪物做成吊飾：擺好姿勢、縮小、併成一個網格（半透明的外皮另外一個），頭上加金色帽扣、圓環和繩子。
 *
 * 描邊重做：原本模型的描邊是給近看用的，光線條就佔了九成的三角形（石頭怪 3 萬個），
 * 吊飾用本體往外撐一圈就好，六種的線也一樣粗。加新的怪物只要在 CHARMS 多寫一筆。
 */
export interface CharmSpec {
  id: string;
  /** 名字（試做面板用） */
  name: string;
  url: string;
  /** 定在哪一段動畫的第幾秒（沒寫就是模型原本的姿勢） */
  pose?: readonly [clip: string, at: number];
  /** 再把哪幾根骨頭扳過去（四元數；龍的尾巴原本垂得比身體還長） */
  bend?: Readonly<Record<string, readonly [number, number, number, number]>>;
  /** 帽扣黏在哪裡（模型自己的 x、z，高度用射線找），要挑平一點的地方 */
  hook: readonly [x: number, z: number];
  /** 帽扣多粗（沒寫就是標準的 1），頭小的要小一點 */
  cap?: number;
  /** 往左右轉幾弧度，挑最好認的角度 */
  turn?: number;
  /** 這些材質太細，不描邊 */
  fine?: RegExp;
  /** 哪個零件挪一點（一趴的眼睛縮在箱子裡，做成吊飾要抬高才看得到） */
  nudge?: readonly [part: string, x: number, y: number, z: number];
  /** 不要的零件（龍手上藏著魚，抓到才會出現） */
  drop?: RegExp;
  /** 比標準大小再大幾倍（細長的看起來會太小） */
  size?: number;
  /** 顏色畫在頂點上（其他的看材質），整隻再亮一點，很黑的龍才看得到身體 */
  lift?: string;
}

export const CHARMS: readonly CharmSpec[] = [
  {
    id: 'slime',
    name: '噗溜',
    url: '/models/mobs/slime.glb',
    hook: [0, 0],
    fine: /Blush|Shine|Core|Ink|Back/,
  },
  {
    id: 'mimic',
    name: '一趴',
    url: '/models/mobs/mimic.glb',
    pose: ['open_loop', 0.1],
    hook: [0, -0.52],
    cap: 0.7,
    nudge: ['MimicEyes', 0, 0.4, 0.12],
    turn: 0.3,
    size: 1.12,
    fine: /Rivet|Ink|Eye|Tooth|Maw|Inside/,
  },
  {
    id: 'rock',
    name: '不敢當',
    url: '/models/mobs/rock.glb',
    pose: ['walk', 0],
    hook: [0, 0.12],
    fine: /Hole|Glow/,
  },
  {
    id: 'treant',
    name: '木耳',
    url: '/models/mobs/treant.glb',
    pose: ['idle', 0],
    hook: [0, 0.24],
    size: 1.1,
    fine: /Glow|Hole/,
  },
  {
    id: 'dragon',
    name: '奧古斯都',
    url: '/models/sigiroll/dragon.glb',
    pose: ['perch', 0],
    // 尾巴繞著腳邊盤一圈，像貓坐著，身體才放得大
    bend: {
      tail2: [0.56, -0.213, -0.615, -0.512],
      tail3: [-0.211, 0.033, 0.192, 0.958],
      tail4: [0.383, 0.019, -0.189, -0.904],
      tail5: [-0.354, -0.096, 0.111, 0.924],
      tail6: [-0.3, -0.08, 0.163, 0.937],
      tail7: [-0.259, -0.073, 0.201, 0.942],
      tail8: [-0.216, -0.056, 0.221, 0.949],
      tail9: [0.176, 0.003, -0.203, -0.963],
    },
    // 扣在頭後面的脖子上，臉才不會被擋住（換造型或姿勢要重找，neck5 那根骨頭附近最平）
    hook: [0.24, -0.35],
    cap: 0.45,
    turn: 0.5,
    fine: /./,
    size: 1.34,
    drop: /^(dragon_fish|giant_)/,
    lift: '#1c1533',
  },
  {
    id: 'crab',
    name: '1P',
    url: '/models/mobs/walker.glb',
    pose: ['idle', 0],
    hook: [0, -0.16],
    turn: 0.35,
    fine: /Glow|Screen|Yellow/,
  },
];

/** 吊飾最高、最寬多少（世界單位，1 大約 1.2 公尺）；從掛鉤到頭頂的繩子多長 */
const TALL = 0.44;
const WIDE = 0.6;
export const CORD = 0.23;
/** 帽扣底部的半徑、露在外面多高 */
const CAP = 0.055;
const LID = 0.033;
/** 描邊多粗 */
const LINE = 0.009;
const INK = new Color('#120f18');
const NONE = new Color(0);
const KEEP = new Set(['position', 'normal']);

/** 一種吊飾：原點是掛鉤，吊飾垂在底下 */
export interface CharmModel {
  spec: CharmSpec;
  solid: BufferGeometry;
  /** 半透明的外皮（噗溜才有） */
  skin: { geometry: BufferGeometry; material: MeshPhongMaterial } | null;
  /** 身體中間離掛鉤多遠（近看時鏡頭對準這裡） */
  middle: number;
}

/** 這個 id 的吊飾怎麼做；不在 CHARMS 裡的另外放（見 core/site/sealed.ts），真的有人掛、有人拿起來才下載 */
export async function specOf(id: string): Promise<CharmSpec | null> {
  const known = CHARMS.find((c) => c.id === id);
  if (known) return known;
  const extra = await sealedC();
  return extra.id === id ? extra : null;
}

export async function loadCharm(spec: CharmSpec): Promise<CharmModel> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(spec.url);
  const root = gltf.scene;
  const clip = gltf.animations.find((c) => c.name === spec.pose?.[0]);
  if (clip) {
    const mixer = new AnimationMixer(root);
    mixer.clipAction(clip).play();
    mixer.setTime(spec.pose![1]);
  }
  for (const [bone, turn] of Object.entries(spec.bend ?? {}))
    root.getObjectByName(bone)?.quaternion.set(...turn);
  if (spec.nudge) {
    const [part, ...by] = spec.nudge;
    root.getObjectByName(part)?.position.add(new Vector3(...by));
  }
  root.rotation.y += spec.turn ?? 0;
  root.updateMatrixWorld(true);
  return build(spec, root);
}

function build(spec: CharmSpec, root: Object3D): CharmModel {
  const solid: BufferGeometry[] = [];
  const skins: BufferGeometry[] = [];
  const outlined: BufferGeometry[] = [];
  let glass: MeshStandardMaterial | null = null;
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (spec.drop && [o, o.parent].some((p) => p && spec.drop!.test(p.name))) return;
    const m = o.material as MeshStandardMaterial;
    if (/line$/i.test(m.name.replace(/\.\d+$/, '')) || /halo/i.test(m.name)) return;
    const g = freeze(o);
    if (!spec.fine?.test(m.name)) outlined.push(g);
    if (m.transparent) {
      skins.push(g);
      glass = m;
      return;
    }
    const glow = m.emissive.clone().multiplyScalar(m.emissiveIntensity);
    if (/^neon_/.test(m.name)) solid.push(paint(g, m.color, m.color));
    else if (spec.lift) solid.push(paint(g, m.color, new Color(spec.lift), true));
    // 發光的眼睛只留自發光，不然再加上陽光就曬成白的
    else solid.push(paint(g, /Glow|Eye/.test(m.name) ? NONE : m.color, glow));
  });

  const [x, z] = spec.hook;
  const at = new Vector3(x, 0, z).applyMatrix4(root.matrixWorld);
  const place = fit([...solid, ...skins], spec, at);
  const all = new Set([...solid, ...skins, ...outlined]);
  all.forEach((g) => g.applyMatrix4(place.matrix));
  const skin = skins.length ? mergeGeometries(skins) : null;
  const lines = outlined.map((g) => outline(g));
  const merged = mergeGeometries([...solid, ...lines, ...fittings(spec.cap ?? 1, place.sink)]);

  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    (o.material as Material).dispose();
  });
  const look = glass as MeshStandardMaterial | null;
  return {
    spec,
    solid: merged,
    skin: skin &&
      look && {
        geometry: skin,
        // 像樹脂一樣有一點反光
        material: new MeshPhongMaterial({
          color: look.color,
          emissive: look.emissive,
          transparent: true,
          opacity: look.opacity,
          shininess: 70,
          specular: '#8fb4c4',
        }),
      },
    middle: CORD + place.height / 2,
  };
}

/** 六種共用的材質：顏色和自發光都寫在頂點上 */
export function charmMaterial(): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;',
      );
  };
  return m;
}

/** 把網格現在的樣子（動畫、骨架、壓縮過的座標都算進去）變成固定的頂點，單面的薄片補上背面 */
function freeze(mesh: Mesh): BufferGeometry {
  const src = mesh.geometry;
  const n = src.attributes['position'].count;
  const at = new Float32Array(n * 3);
  const v = new Vector3();
  if (mesh instanceof SkinnedMesh) mesh.skeleton.update();
  for (let i = 0; i < n; i++)
    mesh
      .getVertexPosition(i, v)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(at, i * 3);
  let index = src.index ? Array.from(src.index.array) : [...Array(n).keys()];
  if (mesh.matrixWorld.determinant() < 0) index = flip(index);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3));
  g.setIndex(index);
  if (mesh instanceof SkinnedMesh || !src.attributes['normal']) g.computeVertexNormals();
  else {
    const normal = new Float32Array(n * 3);
    const turn = mesh.matrixWorld.clone().invert().transpose();
    for (let i = 0; i < n; i++)
      v.fromBufferAttribute(src.attributes['normal'], i)
        .transformDirection(turn)
        .toArray(normal, i * 3);
    g.setAttribute('normal', new BufferAttribute(normal, 3));
  }
  const color = src.attributes['color'];
  if (color) {
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) v.fromBufferAttribute(color, i).toArray(c, i * 3);
    g.setAttribute('color', new BufferAttribute(c, 3));
  }
  return (mesh.material as Material).side === DoubleSide ? mergeGeometries([g, back(g)]) : g;
}

/** 同一塊的背面（翅膀那種薄片兩面都看得到） */
function back(g: BufferGeometry): BufferGeometry {
  const b = g.clone();
  b.setIndex(flip(Array.from(g.index!.array)));
  const n = b.attributes['normal'];
  for (let i = 0; i < n.count * 3; i++) n.array[i] *= -1;
  return b;
}

function flip(index: number[]): number[] {
  const out = index.slice();
  for (let i = 0; i < out.length; i += 3) [out[i], out[i + 2]] = [out[i + 2], out[i]];
  return out;
}

/** 縮到吊飾的大小，把黏帽扣的地方移到繩子底下；sink 是帽扣要往下包多深，邊邊才不會懸空 */
function fit(
  parts: BufferGeometry[],
  spec: CharmSpec,
  hook: Vector3,
): { matrix: Matrix4; height: number; sink: number } {
  const box = new Box3();
  for (const g of parts) box.union(new Box3().setFromBufferAttribute(position(g)));
  const { min, max } = box;
  const k = (spec.size ?? 1) * Math.min(TALL / (max.y - min.y), WIDE / (max.x - min.x));

  const skin = new MeshBasicMaterial({ side: DoubleSide });
  const body = parts.map((g) => new Mesh(g, skin));
  const down = new Vector3(0, -1, 0);
  const drop = (x: number, z: number) => {
    const ray = new Raycaster(new Vector3(x, max.y + 1, z), down);
    return ray.intersectObjects(body, false)[0]?.point.y ?? -Infinity;
  };
  const top = drop(hook.x, hook.z);
  const reach = (CAP * (spec.cap ?? 1)) / k;
  let low = top;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    low = Math.min(low, drop(hook.x + Math.sin(a) * reach, hook.z + Math.cos(a) * reach));
  }
  skin.dispose();

  const matrix = new Matrix4()
    .makeTranslation(0, -CORD, 0)
    .multiply(new Matrix4().makeScale(k, k, k))
    .multiply(new Matrix4().makeTranslation(-hook.x, -top, -hook.z));
  return { matrix, height: (top - min.y) * k, sink: Math.min((top - low) * k, CAP / 2) };
}

function position(g: BufferGeometry): BufferAttribute {
  return g.attributes['position'] as BufferAttribute;
}

/** 描邊：同一塊往外撐一圈、翻面，只看得到輪廓。先把同位置的頂點接起來，轉角才不會裂開 */
function outline(g: BufferGeometry): BufferGeometry {
  const bare = new BufferGeometry();
  bare.setAttribute('position', g.attributes['position'].clone());
  bare.setIndex(g.index!.clone());
  const hull = mergeVertices(bare, 1e-4);
  hull.computeVertexNormals();
  const p = hull.attributes['position'];
  const n = hull.attributes['normal'];
  for (let i = 0; i < p.count; i++)
    p.setXYZ(
      i,
      p.getX(i) + n.getX(i) * LINE,
      p.getY(i) + n.getY(i) * LINE,
      p.getZ(i) + n.getZ(i) * LINE,
    );
  hull.setIndex(flip(Array.from(hull.index!.array)));
  return paint(hull, INK, NONE);
}

/** 金色帽扣（往下包住 sink 那麼深）、圓環、上面的小環和繩子（掛鉤在原點） */
function fittings(cap: number, sink: number): BufferGeometry[] {
  const gold = new Color('#e8b23a');
  const shine = new Color('#4a3208');
  const cord = new Color('#e4574c');
  const ring = 0.05;
  const rope = CORD - 0.03 - ring * 2;
  const tall = LID + 0.017 + sink;
  return [
    paint(
      new CylinderGeometry(0.028, CAP * cap, tall, 14).translate(0, -CORD + LID - tall / 2, 0),
      gold,
      shine,
    ),
    paint(new TorusGeometry(ring, 0.012, 6, 18).translate(0, -CORD + 0.03 + ring, 0), gold, shine),
    paint(new CylinderGeometry(0.012, 0.012, rope, 6).translate(0, -rope / 2, 0), cord, NONE),
    paint(new CylinderGeometry(0.024, 0.024, 0.035, 8).translate(0, -rope + 0.01, 0), cord, NONE),
  ];
}

/** 整塊塗一個顏色（和自發光），painted 是保留原本畫在頂點上的顏色；只留用得到的屬性，才能併在一起 */
export function paint(
  g: BufferGeometry,
  color: Color,
  glow?: Color,
  painted = false,
): BufferGeometry {
  for (const name of Object.keys(g.attributes))
    if (!KEEP.has(name) && !(painted && name === 'color')) g.deleteAttribute(name);
  const n = g.attributes['position'].count;
  const fill = (c: Color) => {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    return new BufferAttribute(a, 3);
  };
  if (!g.attributes['color']) g.setAttribute('color', fill(color));
  if (glow) g.setAttribute('glow', fill(glow));
  return g;
}
