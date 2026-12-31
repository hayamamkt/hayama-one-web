import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './charm-models';
import { RENTAL } from './koko-spot';

/**
 * 小舖旁邊的出租腳踏車：兩排，借給來島上的人騎。首頁和騎車頁擺的是同一批。
 *
 * 模型是騎士騎的大台那款簡化過的（tools/ride-kit/README.md）。車架和其他零件各併成一個網格，
 * 用 GPU instancing 畫，再多台也只有兩次繪製；車架一台一個顏色。
 */

/** 一排幾台、隔多遠；兩排離中心多遠；車頭往旁邊轉多少（斜斜停，從海邊看得到側面） */
const PER_ROW = 4;
const GAP = 0.82;
const ROWS = [-1.3, 1.15];
const TURN = 0.75;
const SIZE = 1.15;
const FRAMES = [
  '#F2857B',
  '#F2B632',
  '#5FB7A5',
  '#6C8FE0',
  '#A07BE0',
  '#F2B632',
  '#5FB7A5',
  '#F2857B',
];

/** 停車架的木頭、牌子的大小（公尺）和貼圖 */
const WOOD = '#A87446';
const DARK = '#8A5A3B';
const SIGN = { w: 1.1, h: 0.72, y: 1.45, x: 1.45, z: 2.35 } as const;
const PIXELS = [330, 216] as const;

export async function loadRentalBikes(): Promise<Group> {
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync('/models/rental_bike.glb');
  const { frame, rest } = bikeParts(gltf.scene);
  const spots = parking();
  const material = new MeshLambertMaterial({ vertexColors: true });
  const frames = new InstancedMesh(frame, new MeshLambertMaterial(), spots.length);
  const others = new InstancedMesh(rest, material, spots.length);
  spots.forEach((m, i) => {
    frames.setMatrixAt(i, m);
    frames.setColorAt(i, new Color(FRAMES[i % FRAMES.length]));
    others.setMatrixAt(i, m);
  });

  const root = new Group();
  root.name = 'thing_rental_bikes';
  root.position.copy(RENTAL.at);
  root.rotation.y = RENTAL.facing;
  root.add(frames, others, new Mesh(woodwork(), material), board());
  root.traverse((o) => (o.castShadow = o.receiveShadow = true));
  return root;
}

/** 每台車停哪、朝哪 */
function parking(): Matrix4[] {
  return ROWS.flatMap((z) =>
    Array.from({ length: PER_ROW }, (_, i) =>
      new Matrix4()
        .makeRotationY(TURN)
        .scale(new Vector3().setScalar(SIZE))
        .setPosition((i - (PER_ROW - 1) / 2) * GAP, 0, z),
    ),
  );
}

/** 車架（要換顏色）和其他零件，各併成一個網格 */
function bikeParts(model: Group): { frame: BufferGeometry; rest: BufferGeometry } {
  const frame: BufferGeometry[] = [];
  const rest: BufferGeometry[] = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { name, color } = o.material as MeshStandardMaterial;
    const geometry = unpack(o.geometry as BufferGeometry).applyMatrix4(o.matrixWorld);
    if (name === 'mint') frame.push(geometry);
    else rest.push(paint(geometry, color));
  });
  return { frame: mergeGeometries(frame), rest: mergeGeometries(rest) };
}

/** 檔案裡的座標壓成整數，要併在一起得先還原成小數 */
function unpack(packed: BufferGeometry): BufferGeometry {
  const g = packed.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') {
      g.deleteAttribute(name);
      continue;
    }
    const a = g.attributes[name]!;
    const xyz = Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]);
    g.setAttribute(name, new Float32BufferAttribute(xyz.flat(), 3));
  }
  return g;
}

/** 兩排車輪前面的橫木，和牌子的柱子 */
function woodwork(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) =>
    parts.push(paint(new BoxGeometry(w, h, d).translate(x, y, z), new Color(color)));
  const length = PER_ROW * GAP;
  for (const row of ROWS) {
    const z = row + 0.62;
    box(length, 0.09, 0.12, 0.45, 0.2, z, WOOD);
    for (const x of [-1, 0, 1]) box(0.1, 0.3, 0.1, 0.45 + (x * (length - 0.2)) / 2, 0.08, z, DARK);
  }
  const { w, h, x, y, z } = SIGN;
  box(0.09, y + h / 2 + 0.3, 0.09, x, (y + h / 2) / 2 - 0.1, z - 0.07, DARK);
  box(w + 0.1, h + 0.1, 0.06, x, y, z - 0.035, WOOD);
  return mergeGeometries(parts);
}

/** 牌子只畫一台腳踏車：不用寫字，三種語言都看得懂 */
function board(): Mesh {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = PIXELS;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#FFF6E4';
  c.fillRect(0, 0, ...PIXELS);
  c.strokeStyle = '#3A2A22';
  c.lineWidth = 12;
  c.lineCap = c.lineJoin = 'round';
  const line = (...points: [number, number][]) => {
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.stroke();
  };
  for (const x of [92, 238]) {
    c.beginPath();
    c.arc(x, 138, 46, 0, Math.PI * 2);
    c.stroke();
  }
  c.strokeStyle = '#D9604F';
  line([92, 138], [130, 78], [208, 78], [158, 138], [92, 138]); // 車架
  line([158, 138], [122, 62]);
  line([238, 138], [202, 52]);
  c.strokeStyle = '#3A2A22';
  line([104, 60], [140, 60]); // 坐墊
  line([202, 52], [230, 46]); // 把手
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const { w, h, x, y, z } = SIGN;
  return new Mesh(new PlaneGeometry(w, h).translate(x, y, z), new MeshLambertMaterial({ map }));
}
