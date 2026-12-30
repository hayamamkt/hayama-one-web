/**
 * 拍吊飾小圖用的小頁面（portraits.mjs 用 esbuild 打包、開瀏覽器跑）：
 * 島上的怪物模型擺正面、透明背景，頭上加一個金色的圓環和一小段繩子。
 */
import {
  AmbientLight,
  AnimationMixer,
  Box3,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { loadMob } from '../../src/app/shared/three/mob-loader';

const SIZE = 256;

/** 吊飾 → 模型、轉幾弧度、擺哪一格動畫 */
interface Pose {
  model: string;
  turn: number;
  clip?: string;
  at?: number;
}

async function shoot(pose: Pose): Promise<{ url: string; clips: string[] }> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE);
  renderer.outputColorSpace = SRGBColorSpace;
  const model = await load(pose.model);
  if (pose.clip) {
    const mixer = new AnimationMixer(model);
    const clip = model.animations.find((a) => a.name === pose.clip);
    if (!clip) throw new Error(`${pose.model} 沒有動畫 ${pose.clip}`);
    mixer.clipAction(clip).play();
    mixer.setTime(pose.at ?? 0);
  }
  model.rotation.y = pose.turn;
  const charm = new Group();
  charm.add(model);
  charm.updateMatrixWorld(true);
  // 縮成一樣大，中心放在原點
  const box = new Box3().setFromObject(model, true);
  const size = box.getSize(new Vector3());
  const k = 1 / Math.max(size.x, size.y);
  model.scale.multiplyScalar(k);
  model.position.sub(box.getCenter(new Vector3()).multiplyScalar(k));
  const top = (size.y * k) / 2;
  const gold = new MeshStandardMaterial({ color: '#f2b632', metalness: 0.35, roughness: 0.35 });
  const ring = new Mesh(new TorusGeometry(0.055, 0.014, 12, 32), gold);
  ring.position.y = top + 0.05;
  const cord = new Mesh(
    new CylinderGeometry(0.01, 0.01, 0.12, 8),
    new MeshStandardMaterial({ color: '#7b4dff' }),
  );
  cord.position.y = top + 0.16;
  charm.add(ring, cord);

  const scene = new Scene();
  const sun = new DirectionalLight('#fff6e6', 2.6);
  sun.position.set(1.5, 3, 4);
  scene.add(charm, new AmbientLight('#dfe8ff', 1.7), sun);
  const camera = new PerspectiveCamera(20, 1, 0.1, 20);
  camera.position.set(0, 0.35, 3.75);
  camera.lookAt(0, 0.1, 0);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.9);
  renderer.dispose();
  return { url, clips: model.animations.map((a) => a.name) };
}

async function load(model: string): Promise<Object3D> {
  if (!model.includes('/')) return loadMob(model);
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(`/models/${model}.glb`);
  gltf.scene.animations = gltf.animations;
  return gltf.scene;
}

(window as unknown as { shoot: typeof shoot }).shoot = shoot;
