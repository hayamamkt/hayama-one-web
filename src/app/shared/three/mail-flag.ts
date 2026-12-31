import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 部屋門口那個紫色信箱（tools/blender/room.py 蓋的）的小旗子和塞出來的信：
 * 有沒拆的信就豎起旗子、露出信封，都拆了旗子放平。首頁和騎車頁共用。
 */

/** 信箱底部的中心（島上的公尺），信箱本身 0.6 × 0.84 × 0.52，開口朝正 z */
export const MAILBOX_AT = new Vector3(-32.1, 2.84, 18.6);
const HALF = { x: 0.3, z: 0.42 };
const TALL = 0.52;

export class MailFlag {
  readonly root = new Group();
  private readonly flag: Mesh;
  private readonly letters: Mesh;

  constructor() {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    // 旗子：轉軸在信箱右側
    this.flag = new Mesh(
      mergeGeometries([
        tint(new CylinderGeometry(0.025, 0.025, 0.62, 8).translate(0, 0.31, 0), '#F7F4EE'),
        tint(new BoxGeometry(0.03, 0.2, 0.32).translate(0, 0.52, 0.16), '#FF5A4F'),
      ]),
      material,
    );
    this.flag.position.set(HALF.x + 0.04, TALL * 0.45, 0);
    // 正面的投信口，和塞不進去的兩封信
    const slot = new Mesh(
      tint(new PlaneGeometry(0.44, 0.07).translate(0, TALL * 0.55, HALF.z + 0.004), '#2B1A66'),
      material,
    );
    this.letters = new Mesh(
      mergeGeometries([
        tint(
          envelope(0.4, 0.26)
            .rotateX(1.25)
            .translate(-0.02, 0.29, HALF.z + 0.1),
          '#FFF6E4',
        ),
        tint(
          envelope(0.3, 0.2)
            .rotateX(1.05)
            .translate(0.05, 0.33, HALF.z + 0.06),
          '#CFE7F5',
        ),
      ]),
      material,
    );
    this.root.name = 'mail_flag';
    this.root.position.copy(MAILBOX_AT);
    this.root.add(this.flag, slot, this.letters);
    this.root.traverse((o) => (o.receiveShadow = true));
    this.set(false);
  }

  /** 有沒有沒拆的信 */
  set(mail: boolean): void {
    this.letters.visible = mail;
    this.flag.rotation.x = mail ? 0 : -Math.PI / 2;
  }
}

const envelope = (w: number, h: number): BufferGeometry => new BoxGeometry(w, h, 0.02);

function tint(g: BufferGeometry, color: string): BufferGeometry {
  const { r, g: green, b } = new Color(color);
  const n = g.getAttribute('position').count;
  g.setAttribute(
    'color',
    new Float32BufferAttribute(Array.from({ length: n }, () => [r, green, b]).flat(), 3),
  );
  return g;
}
