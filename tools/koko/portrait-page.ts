/** 拍摳摳大頭照用的小頁面（portraits.mjs 用 esbuild 打包、開瀏覽器跑）：透明背景，只拍上半身 */
import {
  AmbientLight,
  AnimationMixer,
  DirectionalLight,
  Mesh,
  type MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { KOKO_OUTFITS } from '../../src/app/pages/ride/three/koko-outfits';
import { loadMob } from '../../src/app/shared/three/mob-loader';

const SIZE = 256;

interface Pose {
  clip: string;
  at: number;
  turn: number;
}

async function shoot({ clip, at, turn }: Pose, day: number): Promise<string> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE);
  renderer.outputColorSpace = SRGBColorSpace;
  const koko = await loadMob('koko');
  const { main, trim } = KOKO_OUTFITS[day]!;
  koko.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshLambertMaterial;
    if (m.name === 'Outfit') m.color.set(main);
    else if (m.name === 'OutfitTrim') m.color.set(trim);
  });
  const mixer = new AnimationMixer(koko);
  mixer.clipAction(koko.animations.find((a) => a.name === clip)!).play();
  mixer.setTime(at);
  koko.rotation.y = turn;
  koko.updateMatrixWorld(true);
  const sun = new DirectionalLight('#fff6e6', 2.6);
  sun.position.set(1.5, 3, 4);
  const scene = new Scene();
  scene.add(koko, new AmbientLight('#dfe8ff', 1.7), sun);
  const head = koko.getObjectByName('Head')!.getWorldPosition(new Vector3());
  const camera = new PerspectiveCamera(20, 1, 0.1, 20);
  camera.position.set(0, head.y + 0.2, 2.9);
  camera.lookAt(0, head.y + 0.1, 0);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.9);
  renderer.dispose();
  return url;
}

(window as unknown as { shoot: typeof shoot }).shoot = shoot;
