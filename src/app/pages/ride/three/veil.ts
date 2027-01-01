import { Color, type Material, Mesh, type Object3D } from 'three';

/**
 * 身影的樣子：半透明，但只看得到最外面那一層，顏色淡一點、柔一點，像回憶，不像鬼。
 *
 * 直接把人調成半透明，頭髮裡會透出頭、衣服裡會透出身體，看起來像骨頭。
 * 所以每個零件畫兩次：第一次只記「離鏡頭多近」不上色，第二次才上色，被擋住的那幾層就不會畫出來。
 */

/** 先記深淺，再上色，最後是貼在表面的（臉） */
const DEPTH = 2;
const COLOUR = 3;
const DECAL = 4;
/** 往哪個顏色淡、淡多少（0～1） */
const PALE = '#fff6e6';
const WASH = 0.07;

export class Veil {
  private readonly materials = new Set<Material>();
  private readonly pale = { value: new Color(PALE) };

  /** 網格和材質要是 root 自己的，不能跟別的東西共用 */
  constructor(root: Object3D) {
    const meshes: Mesh[] = [];
    root.traverse((o) => {
      if (o instanceof Mesh) meshes.push(o);
    });
    for (const mesh of meshes) {
      const materials: Material[] = [mesh.material].flat();
      const decal = materials.some((m) => !m.depthWrite);
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.renderOrder = decal ? DECAL : COLOUR;
      for (const m of materials) this.materials.add(m);
      if (!decal) mesh.add(depthOnly(mesh));
    }
    for (const m of this.materials) this.soften(m);
  }

  setOpacity(opacity: number): void {
    for (const m of this.materials) m.opacity = opacity;
  }

  /** 天色：晚上也要跟著暗 */
  setTint(tint: Color): void {
    this.pale.value.set(PALE).multiply(tint);
  }

  private soften(m: Material): void {
    m.transparent = true;
    m.onBeforeCompile = (shader) => {
      shader.uniforms['uPale'] = this.pale;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uPale;')
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uPale, ${WASH});`,
        );
    };
    m.needsUpdate = true;
  }
}

/** 同一個網格再畫一次，只記深淺：材質用同一份，兩次的位置才會分毫不差 */
function depthOnly(mesh: Mesh): Mesh {
  const twin = mesh.clone(false);
  twin.position.set(0, 0, 0);
  twin.quaternion.identity();
  twin.scale.setScalar(1);
  twin.morphTargetInfluences = mesh.morphTargetInfluences;
  twin.renderOrder = DEPTH;
  twin.onBeforeRender = (_r, _s, _c, _g, material) => (material.colorWrite = false);
  twin.onAfterRender = (_r, _s, _c, _g, material) => (material.colorWrite = true);
  return twin;
}
