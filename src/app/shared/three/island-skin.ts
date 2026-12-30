import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three';

/**
 * 島的表面換貼圖：能騎的路鋪石板、海邊的石頭貼 Quaternius 的石頭紋。
 * 模型（Blender 蓋的）沒有貼圖座標，這裡在載入時自己算：
 * - 路：從正上方投下去（世界座標的 x、z），每 COBBLE_TILE 公尺重複一次，路怎麼彎石板都接得起來
 * - 石頭：每個點看它朝哪個方向（上、前、側），從那個方向投（box mapping），石頭轉來轉去紋路跟著轉
 * 首頁的島和騎車頁共用。貼圖在 /models/textures/
 */
const TEXTURES = '/models/textures';
/** 石板路的圖多大一塊（公尺）：一張圖橫的大約 17 顆石頭，一顆十幾公分 */
const COBBLE_TILE = 3;
/** 石頭紋在一顆石頭上重複幾次（石頭最長的那邊算 1） */
const ROCK_REPEAT = 1.2;
/**
 * 石頭紋乘上原本的灰色再乘多少：原圖（Rocks.png）很暗，做成 rocks.jpg 時已經提亮一次（gamma 0.55），
 * 這裡再乘原本的兩種灰，石頭才不會變一顆顆黑炭，淺灰、深灰兩種石頭也還分得出來
 */
const ROCK_LIFT = 2;
/** 海邊的石頭（蓋島時兩種灰色，ride_kit.py 的 rock_templates） */
export const ROCK = /^r_(A39E95|B9B4AA)\b/;
/** 石頭怪（rock.glb）的材質 → 島上哪一種石頭：身體是淺灰的、手腳是深灰的 */
const MONSTER_ROCK: Record<string, string> = { RockSkin: 'r_B9B4AA', RockDark: 'r_A39E95' };

export class IslandSkin {
  /** 貼好石頭紋的海邊石頭材質（材質名字 → 材質），石頭怪也穿這兩件 */
  private readonly rocks = new Map<string, MeshStandardMaterial>();

  private constructor(
    private readonly cobble: Texture,
    private readonly rock: Texture,
  ) {}

  /** 載入貼圖；載不到就是 null（島照舊，不換） */
  static async load(): Promise<IslandSkin | null> {
    const loader = new TextureLoader();
    try {
      const [cobble, rock] = await Promise.all([
        loader.loadAsync(`${TEXTURES}/cobblestone.jpg`),
        loader.loadAsync(`${TEXTURES}/rocks.jpg`),
      ]);
      for (const t of [cobble, rock]) {
        t.wrapS = t.wrapT = RepeatWrapping;
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
      }
      return new IslandSkin(cobble, rock);
    } catch (err) {
      console.warn('島的貼圖載入失敗', err);
      return null;
    }
  }

  /**
   * 能騎的路（物件 roads）和廣場的走道（plaza_walk）鋪石板。每個物件裡面面積最大的那塊是路面，其他的（路邊的白線）不動。
   * （白線是細細長長的一條，頂點反而比路面多，所以看面積不看頂點數）
   * 在 Look.adopt 之後叫：換的是整理好的材質
   */
  paveRoads(root: Object3D): void {
    for (const name of ['roads', 'plaza_walk']) this.pave(root.getObjectByName(name));
  }

  private pave(roads: Object3D | undefined): void {
    if (!roads) return;
    const meshes: Mesh[] = [];
    roads.traverse((o) => {
      if (o instanceof Mesh) meshes.push(o);
    });
    const surface = meshes.sort((a, b) => area(b.geometry) - area(a.geometry))[0];
    if (!surface) return;
    surface.updateMatrixWorld(true);
    planarUv(surface.geometry, surface.matrixWorld.elements, COBBLE_TILE);
    surface.material = textured(
      surface.material as MeshStandardMaterial,
      this.cobble,
      0.95,
      new Color(0xffffff),
    );
  }

  /** 海邊落差的岩壁：地形著色器（Breeze.ground）照地形上的岩壁記號貼上同一張石頭紋 */
  dressCliffs(breeze: { uniforms: { uRockMap: { value: Texture | null }; uRockOn: { value: number } } }): void {
    breeze.uniforms.uRockMap.value = this.rock;
    breeze.uniforms.uRockOn.value = 1;
  }

  /** 海邊的石頭（植物檔裡兩種灰色的）貼石頭紋 */
  dressRocks(plants: Object3D): void {
    const done = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    plants.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
      if (!ROCK.test(o.material.name)) return;
      if (!o.geometry.attributes['uv']) boxUv(o.geometry, ROCK_REPEAT);
      let m = done.get(o.material);
      if (!m)
        done.set(
          o.material,
          (m = textured(
            o.material,
            this.rock,
            1,
            o.material.color.clone().multiplyScalar(ROCK_LIFT),
          )),
        );
      o.material = m;
      this.rocks.set(m.name.slice(0, 'r_XXXXXX'.length), m);
    });
  }

  /**
   * 石頭怪換上跟海邊石頭一模一樣的材質（同一份），蹲在真的石頭旁邊才分不出來。
   * 在 dressRocks 之後叫；石頭怪的網格一樣沒有貼圖座標，照 box mapping 算
   */
  dressLikeRocks(monster: Object3D): void {
    monster.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const rock = this.rocks.get(MONSTER_ROCK[(o.material as Material).name] ?? '');
      if (!rock) return;
      if (!o.geometry.attributes['uv']) boxUv(o.geometry, ROCK_REPEAT);
      o.material = rock;
    });
  }

  dispose(): void {
    this.cobble.dispose();
    this.rock.dispose();
  }
}

/** 網格的表面積（網格自己的座標；同一個物件底下的網格縮放一樣，比大小就夠了） */
function area(g: BufferGeometry): number {
  const pos = g.attributes['position'];
  const index = g.index;
  const n = index ? index.count : pos.count;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let sum = 0;
  for (let i = 0; i < n; i += 3) {
    const at = (k: number) => (index ? index.getX(i + k) : i + k);
    a.fromBufferAttribute(pos, at(0));
    b.fromBufferAttribute(pos, at(1)).sub(a);
    c.fromBufferAttribute(pos, at(2)).sub(a);
    sum += b.cross(c).length() / 2;
  }
  return sum;
}

/** 換成貼圖的材質：貼圖再乘 color，粗糙度照給的（名字不變：拍照認風景看材質名字） */
function textured(
  src: MeshStandardMaterial,
  map: Texture,
  roughness: number,
  color: Color,
): MeshStandardMaterial {
  const m = src.clone();
  m.map = map;
  m.color = color;
  m.vertexColors = false;
  m.roughness = roughness;
  m.needsUpdate = true;
  return m;
}

/** 從正上方投：貼圖座標 = 世界座標的 x、z ÷ tile（matrix 是網格的 matrixWorld） */
export function planarUv(geometry: BufferGeometry, matrix: ArrayLike<number>, tile: number): void {
  const pos = geometry.attributes['position'];
  const uv = new Float32Array(pos.count * 2);
  const m = matrix;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    uv[i * 2] = wx / tile;
    uv[i * 2 + 1] = wz / tile;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}

/**
 * 從三個方向投（box mapping）：每個點看法線朝哪個軸最多，就用另外兩個軸當貼圖座標。
 * 座標先照網格最長的那邊縮成 0～1（模型壓縮過，原始數字的單位不一定是公尺），再乘 repeat
 */
export function boxUv(geometry: BufferGeometry, repeat: number): void {
  const pos = geometry.attributes['position'];
  const normal = geometry.attributes['normal'];
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = box.getSize(new Vector3());
  const scale = repeat / (Math.max(size.x, size.y, size.z) || 1);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) - box.min.x) * scale;
    const y = (pos.getY(i) - box.min.y) * scale;
    const z = (pos.getZ(i) - box.min.z) * scale;
    const nx = Math.abs(normal ? normal.getX(i) : 0);
    const ny = Math.abs(normal ? normal.getY(i) : 1);
    const nz = Math.abs(normal ? normal.getZ(i) : 0);
    const [u, v] = ny >= nx && ny >= nz ? [x, z] : nx >= nz ? [z, y] : [x, y];
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}
