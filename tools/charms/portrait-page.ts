/**
 * 拍吊飾小圖用的小頁面（portraits.mjs 用 esbuild 打包、開瀏覽器跑）：
 * 直接用碼頭架子上的吊飾模型（charm-models.ts），造型改了重拍就會一樣。透明背景，光線跟島上的白天差不多。
 */
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  charmMaterial,
  CHARMS,
  loadCharm,
  specOf,
} from '../../src/app/pages/ride/three/charm-models';

const SIZE = 256;
/** 先畫大張再縮小，邊緣才平滑 */
const SHARP = 3;

async function shoot(id: string): Promise<string> {
  const { solid, skin } = await loadCharm((await specOf(id))!);
  const scene = new Scene();
  scene.add(new Mesh(solid, charmMaterial()));
  if (skin) scene.add(new Mesh(skin.geometry, skin.material));
  const sun = new DirectionalLight('#ffe1b8', 2.6);
  sun.position.set(1.5, 3, 4);
  scene.add(new HemisphereLight('#fff4e0', '#7fb0b0', 1.7), sun);

  const box = new Box3().setFromObject(scene);
  const size = box.getSize(new Vector3());
  const middle = box.getCenter(new Vector3());
  const camera = new PerspectiveCamera(18, 1, 0.1, 20);
  const half = (Math.max(size.x, size.y) / 2) * 1.06;
  const far = half / Math.tan((9 * Math.PI) / 180) + size.z / 2;
  camera.position.set(middle.x, middle.y + far * 0.08, middle.z + far);
  camera.lookAt(middle);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE * SHARP, SIZE * SHARP);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.render(scene, camera);
  const small = document.createElement('canvas');
  small.width = small.height = SIZE;
  const ctx = small.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, SIZE, SIZE);
  renderer.dispose();
  return small.toDataURL('image/webp', 0.9);
}

Object.assign(window, { shoot, ids: CHARMS.map((c) => c.id) });
