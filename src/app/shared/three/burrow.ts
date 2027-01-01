import {
  type BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { HOME_SHOP } from '../../pages/ride/three/koko-spot';
import type { Spot } from './nav-grid';
import { fishbone, paint, weld } from './painted';

/**
 * 哥布林的地道：一個洞口在希戟羅之塔旁邊，另一個在小舖的攤子邊。首頁和騎車頁共用。
 *
 * 沒有真的挖地形：洞口是一圈土和石頭，中間一片黑黑的蓋在草地上，哥布林往下沉到地底就看不到了。
 */

/** 一個洞口：洞在哪、爬出來站在哪 */
export interface Hole {
  at: Spot;
  beside: Spot;
}

export interface Tunnel {
  /** 塔旁邊的、小舖旁邊的 */
  tower: Hole;
  shop: Hole;
  /** 骨頭一包一包放在哪：小舖旁邊，不擋路也不擋櫃檯 */
  sacks: readonly Spot[];
}

/** 洞口連土堆的半徑（公尺）：不長草，也不能走上去 */
export const BURROW_R = 0.95;
/** 洞多大、黑色那片離地多高、土堆的粗細 */
const MOUTH = 0.66;
const LIFT = 0.07;
const RIM = 0.2;

/** 小舖旁邊的東西照攤子的座標擺：攤子的左後方，站在櫃檯前看得到，客人站的正面和馬路都空著 */
const atShop = (x: number, z: number): Spot => {
  const { at, facing } = HOME_SHOP;
  const [c, s] = [Math.cos(facing), Math.sin(facing)];
  return [at.x + x * c + z * s, at.z - x * s + z * c];
};

export const TUNNEL: Tunnel = {
  tower: { at: [30.4, -31.4], beside: [29.2, -30.4] },
  shop: { at: atShop(-3, 0.6), beside: atShop(-2.65, -0.75) },
  sacks: [atShop(-3.6, -1), atShop(-3.3, -1.95), atShop(-2.4, -2.1)],
};

/** 這裡是洞口嗎（鋪草皮時跳過） */
export const onBurrow = (x: number, z: number): boolean =>
  [TUNNEL.tower, TUNNEL.shop].some(({ at }) => Math.hypot(x - at[0], z - at[1]) < BURROW_R);

/** 兩個洞口的模型。height 是地面高度，洞口會跟著坡度斜 */
export function buildBurrows(height: (x: number, z: number) => number): Group[] {
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const shape = burrow();
  return [TUNNEL.tower, TUNNEL.shop].map(({ at: [x, z] }, i) => {
    const root = new Group();
    root.name = `thing_burrow_${i}`;
    const mesh = new Mesh(shape, material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    root.position.set(x, height(x, z), z);
    const d = MOUTH;
    const slope = new Vector3(
      height(x - d, z) - height(x + d, z),
      2 * d,
      height(x, z - d) - height(x, z + d),
    );
    root.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), slope.normalize());
    return root;
  });
}

const DIRT = ['#8A6242', '#7A5539'];
const STONES = ['#B9B1A3', '#A59C8E', '#C7BFB0'];
const [DARK, WOOD] = ['#17100E', '#A87446'];

function burrow(): BufferGeometry {
  const parts = [
    paint(new CircleGeometry(MOUTH, 24).rotateX(-Math.PI / 2).translate(0, LIFT, 0), DARK),
    paint(
      new TorusGeometry(MOUTH + 0.08, RIM, 6, 18).rotateX(Math.PI / 2).scale(1, 0.8, 1),
      DIRT[0],
    ),
  ];
  // 圍一圈大小不一的石頭和土塊
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    const size = 0.11 + 0.07 * ((i * 0.618) % 1);
    const r = MOUTH + 0.14 + 0.06 * ((i * 0.37) % 1);
    const color = i % 4 ? STONES[i % STONES.length] : DIRT[1];
    const stone = new IcosahedronGeometry(size, 0).scale(1.2, 0.85, 1).rotateY(i * 1.7);
    parts.push(paint(stone.translate(Math.cos(a) * r, 0.13, Math.sin(a) * r), color));
  }
  parts.push(...sign());
  return weld(parts);
}

/** 洞口後面插一支歪歪的木樁，上面綁一根骨頭：這是誰的地道，不用寫字也看得懂 */
function sign(): BufferGeometry[] {
  const bone = fishbone(0.4).map((g) => g.rotateZ(1.2).translate(0, 0.74, 0.07));
  const stake = paint(new CylinderGeometry(0.045, 0.06, 1, 6).translate(0, 0.45, 0), WOOD);
  return [stake, ...bone].map((g) => g.rotateZ(0.12).translate(-0.1, 0, -MOUTH - 0.2));
}
