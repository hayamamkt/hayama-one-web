import {
  Box3,
  FrontSide,
  Material,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * 載入美術做的島民模型（tools/blender/build_mobs.py 整理過，放在 /models/mobs/）。
 *
 * 模型的約定：原點在腳底、臉朝 +Z；名字以 Line 結尾的描邊外殼、以 Back 結尾的半透明外皮內壁，
 * 法線都朝內。這裡把材質換成 Lambert 並且只畫正面，描邊就會變成輪廓線、內壁會從外皮透出來。
 * 模型帶的動畫放在回傳物件的 animations（沒有就是空的）。
 */
export async function loadMob(name: string): Promise<Object3D> {
  const gltf = await new GLTFLoader().loadAsync(`/models/mobs/${name}.glb`);
  const root = gltf.scene;
  root.animations = gltf.animations;
  const converted = new Map<Material, MeshLambertMaterial>();
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.castShadow = !obj.name.endsWith('Line') && !obj.name.endsWith('Outline');
    obj.material = toLambert(obj.material, converted);
  });
  return root;
}

/** 把模型等比例縮放到指定高度（世界單位），回傳縮放倍率 */
export function fitHeight(root: Object3D, height: number): number {
  root.scale.setScalar(1);
  const size = new Box3().setFromObject(root).getSize(new Vector3());
  const k = height / size.y;
  root.scale.setScalar(k);
  return k;
}

/** 保留顏色、紋理、自發光與半透明 */
function toLambert(
  src: Material | Material[],
  cache: Map<Material, MeshLambertMaterial>,
): MeshLambertMaterial {
  const s = (Array.isArray(src) ? src[0] : src) as MeshStandardMaterial;
  let m = cache.get(s);
  if (!m) {
    m = new MeshLambertMaterial({
      color: s.color,
      map: s.map,
      emissive: s.emissive,
      emissiveIntensity: s.emissiveIntensity,
      transparent: s.transparent,
      opacity: s.opacity,
      side: FrontSide,
    });
    m.name = s.name;
    cache.set(s, m);
    s.map = null; // 紋理交給新材質，dispose 舊材質時不要一起丟掉
    s.dispose();
  }
  return m;
}
