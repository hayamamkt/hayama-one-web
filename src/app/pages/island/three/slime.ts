import {
  FrontSide,
  Material,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * 在廣場附近散步的史萊姆。模型是美術做的（tools/blender/build_mobs.py 整理過）：
 * 原點在腳底、臉朝 +Z；Face* 節點是表情；*Line（描邊外殼）和 *Back（半透明外皮的內壁）法線朝內。
 * 戳牠一下會彈起來（模型有 FaceHurt 的話，也會露出受傷的臉）。
 */
const MODEL_URL = '/models/mobs/slime.glb';
const SCALE = 0.6;
const GROUND = 1.1;
const WALK_RADIUS = 4.4;
const POKE_TIME = 0.9;

export class Slime {
  private pokedAt = -Infinity;
  private hurt = false;

  private constructor(
    readonly root: Object3D,
    private readonly faces: { normal?: Object3D; hurt?: Object3D },
    private readonly home: [number, number],
  ) {}

  static async load(home: [number, number]): Promise<Slime> {
    const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
    const root = gltf.scene;
    const converted = new Map<Material, MeshLambertMaterial>();
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = !obj.name.endsWith('Line');
      obj.material = toLambert(obj.material, converted);
    });
    root.scale.setScalar(SCALE);
    const slime = new Slime(
      root,
      { normal: root.getObjectByName('FaceNormal'), hurt: root.getObjectByName('FaceHurt') },
      home,
    );
    slime.setHurt(false);
    slime.update(0, false);
    return slime;
  }

  /** 這個物件是不是史萊姆身上的一部分（點選用） */
  owns(obj: Object3D | null): boolean {
    for (let o = obj; o; o = o.parent) if (o === this.root) return true;
    return false;
  }

  poke(t: number): void {
    this.pokedAt = t;
  }

  /** 每一格呼叫。回傳 true 表示外觀變了、需要重畫（給關掉動畫時用） */
  update(t: number, animate: boolean): boolean {
    const k = (t - this.pokedAt) / POKE_TIME;
    const poked = k >= 0 && k < 1;
    const changed = poked !== this.hurt;
    this.setHurt(poked);

    const [hx, hz] = this.home;
    if (!animate) {
      // 不動：站在往沙灘的小路上（路上不種樹，不會被擋住），看著鏡頭
      const a = 1.95;
      this.root.position.set(
        hx + Math.cos(a) * WALK_RADIUS,
        GROUND,
        hz + Math.sin(a) * WALK_RADIUS,
      );
      this.root.rotation.y = 0;
      return changed;
    }

    // 繞著廣場散步，一跳一跳；被戳的時候跳高一點、轉過來看鏡頭
    const a = t * 0.18;
    const r = WALK_RADIUS + Math.sin(t * 0.37) * 0.4;
    const hop = poked ? Math.sin(Math.PI * k) * 2.4 : Math.abs(Math.sin(t * 3.2));
    this.root.position.set(hx + Math.cos(a) * r, GROUND + hop * 0.3, hz + Math.sin(a) * r);
    this.root.rotation.y = poked ? 0 : Math.atan2(-Math.sin(a), Math.cos(a));
    const squash = poked ? 0 : 1 - hop;
    this.root.scale.set(
      SCALE * (1 + squash * 0.12),
      SCALE * (0.88 + (1 - squash) * 0.16),
      SCALE * (1 + squash * 0.12),
    );
    return changed;
  }

  private setHurt(hurt: boolean): void {
    this.hurt = hurt;
    if (this.faces.normal) this.faces.normal.visible = !hurt;
    if (this.faces.hurt) this.faces.hurt.visible = hurt;
  }
}

/**
 * 模型的材質轉成 Lambert，保留自發光與半透明。
 * 只畫正面：朝內的描邊外殼變成輪廓線，朝內的內壁從半透明的外皮透出來
 */
function toLambert(
  src: Material | Material[],
  cache: Map<Material, MeshLambertMaterial>,
): MeshLambertMaterial {
  const s = (Array.isArray(src) ? src[0] : src) as MeshStandardMaterial;
  let m = cache.get(s);
  if (!m) {
    m = new MeshLambertMaterial({
      color: s.color,
      emissive: s.emissive,
      emissiveIntensity: s.emissiveIntensity,
      transparent: s.transparent,
      opacity: s.opacity,
      side: FrontSide,
    });
    m.name = s.name;
    cache.set(s, m);
    s.dispose();
  }
  return m;
}
