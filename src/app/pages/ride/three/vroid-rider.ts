import {
  type Bone,
  type Material,
  Mesh,
  type MeshBasicMaterial,
  MeshToonMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * VRoid Studio 捏的騎士（tools/blender/ride_vroid.py 擺好上半身：坐在座墊上、雙手握把手）。
 * 模型的座標就是腳踏車的座標（車頭朝 +z），直接掛在車身底下。
 * 腿照踏板位置即時擺：大腿、小腿兩節的反向運動學，膝蓋往前彎，腳掌保持原本的角度。
 * 材質換成卡通材質（兩階的明暗），保留 VRoid 的貼圖。
 */

/** 腳掌踩在踏板上時，腳踝在踏板面的哪裡（車身座標的位移）：上面一點、後面一點 */
const ANKLE = new Vector3(0, 0.09, -0.07);
/** 膝蓋往哪邊彎：前面、稍微往外 */
const KNEE_FORWARD = new Vector3(0, 0, 1);

interface Leg {
  upper: Bone;
  lower: Bone;
  foot: Bone;
  /** 髖關節的位置（模型座標，不會動） */
  hip: Vector3;
  thigh: number;
  shin: number;
  /** 站好的時候各節骨頭的方向（往下一節）、在模型座標的轉向 */
  upperDir: Vector3;
  lowerDir: Vector3;
  upperRest: Quaternion;
  lowerRest: Quaternion;
  footRest: Quaternion;
  /** 大腿上面那根骨頭（骨盆）在模型座標的轉向 */
  parentRest: Quaternion;
}

export class VroidRider {
  private readonly legs = new Map<'l' | 'r', Leg>();

  static async load(url: string): Promise<VroidRider> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url);
    return new VroidRider(gltf.scene);
  }

  private constructor(readonly root: Object3D) {
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.material = toon(obj.material as MeshBasicMaterial);
      obj.castShadow = true;
      obj.frustumCulled = false; // 腿彎起來會超出原本的邊界
    });
    for (const [side, s] of [
      ['l', 'L'],
      ['r', 'R'],
    ] as const) {
      const bone = (n: string) => root.getObjectByName(`J_Bip_${s}_${n}`) as Bone | undefined;
      const upper = bone('UpperLeg');
      const lower = bone('LowerLeg');
      const foot = bone('Foot');
      if (!upper || !lower || !foot || !upper.parent) continue;
      const at = (o: Object3D) => o.getWorldPosition(new Vector3());
      const turn = (o: Object3D) => o.getWorldQuaternion(new Quaternion());
      const [hip, knee, ankle] = [at(upper), at(lower), at(foot)];
      this.legs.set(side, {
        upper,
        lower,
        foot,
        hip,
        thigh: hip.distanceTo(knee),
        shin: knee.distanceTo(ankle),
        upperDir: knee.clone().sub(hip).normalize(),
        lowerDir: ankle.clone().sub(knee).normalize(),
        upperRest: turn(upper),
        lowerRest: turn(lower),
        footRest: turn(foot),
        parentRest: turn(upper.parent),
      });
    }
  }

  /** 兩隻腳踩在哪（車身座標：踏板面上的一點） */
  setFeet(left: Vector3, right: Vector3): void {
    this.poseLeg(this.legs.get('l'), left);
    this.poseLeg(this.legs.get('r'), right);
  }

  private poseLeg(leg: Leg | undefined, pedal: Vector3): void {
    if (!leg) return;
    const ankle = pedal.clone().add(ANKLE);
    const toAnkle = ankle.clone().sub(leg.hip);
    const d = Math.min(
      Math.max(toAnkle.length(), Math.abs(leg.thigh - leg.shin) + 1e-3),
      leg.thigh + leg.shin - 1e-3,
    );
    const dir = toAnkle.normalize();
    // 膝蓋：沿著髖→腳踝走 along，再往「前面」（跟 dir 垂直的那個方向）推 h
    const along = (leg.thigh * leg.thigh - leg.shin * leg.shin + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, leg.thigh * leg.thigh - along * along));
    const bend = KNEE_FORWARD.clone().addScaledVector(dir, -KNEE_FORWARD.dot(dir)).normalize();
    const knee = leg.hip.clone().addScaledVector(dir, along).addScaledVector(bend, h);
    ankle.copy(leg.hip).addScaledVector(dir, d);

    // 每一節：把站好時的方向轉到新的方向；骨頭存的是相對上一節的轉向
    const upper = aim(leg.upperDir, knee.clone().sub(leg.hip), leg.upperRest);
    const lower = aim(leg.lowerDir, ankle.clone().sub(knee), leg.lowerRest);
    leg.upper.quaternion.copy(leg.parentRest.clone().invert().multiply(upper));
    leg.lower.quaternion.copy(upper.clone().invert().multiply(lower));
    leg.foot.quaternion.copy(lower.clone().invert().multiply(leg.footRest)); // 腳掌維持原本的角度
  }
}

/** 站好時朝 from、轉向是 rest 的骨頭，改成朝 to 之後的轉向（模型座標） */
function aim(from: Vector3, to: Vector3, rest: Quaternion): Quaternion {
  return new Quaternion().setFromUnitVectors(from, to.normalize()).multiply(rest);
}

/** VRoid 的材質（glTF 裡是不受光的）換成卡通材質：貼圖照舊，受光時分成亮、暗兩階 */
function toon(src: MeshBasicMaterial): Material {
  const m = new MeshToonMaterial({
    name: src.name,
    color: src.color,
    map: src.map,
    transparent: src.transparent,
    alphaTest: src.alphaTest,
    side: src.side,
    depthWrite: src.depthWrite,
  });
  src.dispose();
  return m;
}
