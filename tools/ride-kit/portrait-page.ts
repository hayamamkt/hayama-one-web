/**
 * 拍換裝面板的大頭照用的小頁面（portraits.mjs 用 esbuild 打包、開瀏覽器跑）。
 * 騎士用網站同一份程式（rider.ts）穿上四個人的預設造型，鏡頭對著頭，透明背景。
 */
import { PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { lookOf } from '../../src/app/core/site/outfit';
import { extraKit, ITEMS, LOOKS, type RiderId } from '../../src/app/core/site/rider-kit';
import { HAIR_COLS } from '../../src/app/pages/ride/looks/thumbs';
import { Rider } from '../../src/app/pages/ride/three/rider';

const SIZE = 160;
const KIT = '/public/models/ride/kit';

async function shoot(id: RiderId): Promise<string> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE);
  renderer.outputColorSpace = SRGBColorSpace;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const look = LOOKS[id];
  const rider = new Rider(await loader.loadAsync(`${KIT}/rider_${look.model}.glb`), look.model);
  rider.setOutfit(lookOf(id));
  const scene = new Scene();
  scene.add(rider.root);
  rider.root.updateMatrixWorld(true);
  const head = rider.root.getObjectByName('Head')!.getWorldPosition(new Vector3());
  // 臉的中心比頭的骨頭高一點；鏡頭在正前方偏右一點、跟眼睛差不多高
  const target = head.clone().add(new Vector3(0, 0.16, 0));
  const camera = new PerspectiveCamera(24, 1, 0.05, 20);
  camera.position.copy(target).add(new Vector3(-0.5, 0.06, 1.7));
  camera.lookAt(target);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.92);
  renderer.dispose();
  return url;
}

/** 重點在後腦勺的髮型，從背後拍 */
const FROM_BEHIND = /Pony|HalfUp|Chignon|ManBun|Wolf|Cornrows/;

/** 每一種髮型一格，拼成一大張（換裝面板的髮型小照片） */
async function hair(): Promise<string> {
  const cell = 132;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(cell, cell);
  renderer.outputColorSpace = SRGBColorSpace;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const rider = new Rider(await loader.loadAsync(`${KIT}/rider_kid.glb`), 'kid');
  rider.addExtra(await loader.loadAsync(`/public${extraKit('kid')}`));
  const scene = new Scene();
  scene.add(rider.root);
  rider.root.updateMatrixWorld(true);
  const target = rider.root.getObjectByName('Head')!.getWorldPosition(new Vector3());
  target.y += 0.15;
  const camera = new PerspectiveCamera(21, 1, 0.05, 20);
  const sheet = document.createElement('canvas');
  sheet.width = cell * HAIR_COLS;
  sheet.height = cell * Math.ceil(ITEMS.hair.length / HAIR_COLS);
  const out = sheet.getContext('2d')!;
  ITEMS.hair.forEach(({ value }, i) => {
    const back = FROM_BEHIND.test(value) && value !== 'Hair_SidePony';
    camera.position.copy(target).add(new Vector3(back ? -1.7 : -1.25, 0.25, back ? -1.3 : 1.75));
    camera.lookAt(target);
    const o = lookOf('girl');
    rider.setOutfit({ ...o, pick: { ...o.pick, hair: i } });
    renderer.render(scene, camera);
    out.drawImage(renderer.domElement, (i % HAIR_COLS) * cell, Math.floor(i / HAIR_COLS) * cell);
  });
  renderer.dispose();
  return sheet.toDataURL('image/webp', 0.88);
}

Object.assign(window, { shoot, hair });
