import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  TubeGeometry,
  Vector3,
} from 'three';

/** 街機小螃蟹的充電座：電玩館旁邊一根小柱子，上面有燈；充電時才看得到接到牠背上的線 */
const HEIGHT = 2.1;
const DARK = '#2b3350';
const CREAM = '#efe7d6';
const LAMP = '#2fe06a';
const CABLE = '#ffc83d';

export class ChargePost {
  readonly root = new Group();
  private readonly lamp = new MeshLambertMaterial({ color: '#1d3a28', emissive: LAMP });
  private readonly cable: Mesh;

  /** at 是柱子底部，socket 是小螃蟹停好時的充電孔（都是世界座標） */
  constructor(at: Vector3, socket: Vector3) {
    const dark = new MeshLambertMaterial({ color: DARK });
    const cream = new MeshLambertMaterial({ color: CREAM });
    const box = (w: number, h: number, d: number, y: number, mat: MeshLambertMaterial, z = 0) => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), mat);
      mesh.position.set(at.x, at.y + y, at.z + z);
      mesh.castShadow = true;
      this.root.add(mesh);
    };
    box(0.7, 0.14, 0.6, 0.07, dark);
    box(0.42, HEIGHT - 0.4, 0.34, HEIGHT / 2 - 0.1, cream);
    box(0.54, 0.34, 0.46, HEIGHT - 0.17, dark);
    box(0.24, 0.62, 0.04, 1.12, this.lamp, 0.18); // 正面的電量燈

    const from = new Vector3(at.x + 0.27, at.y + HEIGHT - 0.2, at.z);
    const middle = from.clone().lerp(socket, 0.5);
    middle.y = Math.max(from.y, socket.y) + 0.3; // 從牠的腿上面拱過去，不會穿過去
    const curve = new CatmullRomCurve3([from, middle, socket]);
    // 自己帶一點光，晚上才看得到
    const yellow = new MeshLambertMaterial({
      color: CABLE,
      emissive: CABLE,
      emissiveIntensity: 0.25,
    });
    this.cable = new Mesh(new TubeGeometry(curve, 24, 0.07, 8), yellow);
    this.cable.castShadow = true;
    const plug = new Mesh(new CylinderGeometry(0.1, 0.1, 0.22, 10), this.lamp);
    plug.position.copy(socket);
    this.cable.add(plug);
    this.root.add(this.cable);
  }

  /** 插上、拔掉充電線 */
  plug(on: boolean): void {
    this.cable.visible = on;
  }

  /** 燈多亮 */
  glow(intensity: number): void {
    this.lamp.emissiveIntensity = intensity;
  }
}
