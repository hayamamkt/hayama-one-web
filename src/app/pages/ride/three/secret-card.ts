import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';

/** 卡片多大（吊飾的座標：掛鉤在原點，往下掛）、繩子多長 */
const W = 0.44;
const H = 0.575;
const STRING = 0.14;
const PIXELS = [208, 272] as const;

/** 還沒拍到的吊飾：掛一張「？」卡片，看不出後面是誰。每一種都長一樣 */
export function secretCard(): Group {
  const face = new CanvasTexture(paint());
  face.colorSpace = SRGBColorSpace;
  face.anisotropy = 8;
  const paper = new MeshStandardMaterial({ map: face, roughness: 0.9 });
  paper.addEventListener('dispose', () => face.dispose());
  const card = new Mesh(new BoxGeometry(W, H, 0.03).translate(0, -STRING - H / 2, 0), paper);
  const string = new Mesh(
    new CylinderGeometry(0.012, 0.012, STRING, 6).translate(0, -STRING / 2, 0),
    new MeshStandardMaterial({ color: '#c8452f', roughness: 0.9 }),
  );
  return new Group().add(card, string);
}

function paint(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const [w, h] = ([canvas.width, canvas.height] = PIXELS);
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff6e4';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#7b4dff';
  c.lineWidth = 8;
  c.strokeRect(16, 16, w - 32, h - 32);
  c.fillStyle = '#7b4dff';
  c.font = '900 170px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('?', w / 2, h / 2 + 10);
  return canvas;
}
