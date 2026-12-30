import { type Material, Matrix4, Mesh, type Object3D } from 'three';

/**
 * 跑得快的東西（腳踏車），身上的影子要跟得上。
 *
 * 降畫質時陰影隔幾格才重畫（quality.ts 的 shadowGap），中間那幾格車子已經往前跑了，
 * 照現在的位置去查舊的陰影圖，會查到自己留在原地的影子：車身和輪框一格暗、一格亮，一直閃。
 * 所以查的時候先退回「上次畫陰影時站的地方」，答案就跟那一格一樣。不用多畫陰影，舊手機也不會變慢。
 */
export class OwnShade {
  /** 上次重畫陰影時，root 在世界上的位置和方向 */
  private readonly drawn = new Matrix4();
  /** 從現在的位置退回那時候的位置 */
  private readonly rewind = { value: new Matrix4() };

  constructor(private readonly root: Object3D) {}

  /** root 底下這個物件的材質都照這個規則查陰影（材質要是它自己的，不能跟別的東西共用） */
  adopt(part: Object3D): void {
    const materials = new Set<Material>();
    part.traverse((o) => {
      if (o instanceof Mesh) for (const m of [o.material].flat()) materials.add(m);
    });
    for (const m of materials) {
      m.onBeforeCompile = (shader) => {
        shader.uniforms['uRewind'] = this.rewind;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform mat4 uRewind;')
          .replace(
            '#include <shadowmap_vertex>',
            `#ifdef USE_SHADOWMAP
              vec4 stillPosition = worldPosition;
              worldPosition = uRewind * worldPosition;
            #endif
            #include <shadowmap_vertex>
            #ifdef USE_SHADOWMAP
              worldPosition = stillPosition;
            #endif`,
          );
      };
      m.needsUpdate = true;
    }
  }

  /** 每次畫之前叫；fresh 是這一格會重畫陰影 */
  update(fresh: boolean): void {
    this.root.updateWorldMatrix(true, false);
    if (fresh) {
      this.drawn.copy(this.root.matrixWorld);
      this.rewind.value.identity();
    } else this.rewind.value.copy(this.root.matrixWorld).invert().premultiply(this.drawn);
  }
}
