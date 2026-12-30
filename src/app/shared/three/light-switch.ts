import { type Camera, Light, Mesh, type Scene, type WebGLRenderer } from 'three';

/** 著色器最多等多久（毫秒）：驅動程式一直不回報就算了，直接試畫 */
const PATIENCE = 8000;
/** 每一格試畫幾個 */
const BATCH = 3;
/** 試畫用的圖層：平常的鏡頭看不到（30、31 是拍照的物件 ID 圖） */
const TRIAL_LAYER = 29;

/**
 * 場景裡的燈（路燈、招牌、車燈）的總開關。
 *
 * 看得到的燈多一盞、少一盞，Three.js 就要把全部材質的著色器重編一次；直接打開，畫面會凍住。
 * 這裡先讓顯示卡在背景把「有燈的版本」編好，再每一格偷偷試畫幾個（顯示卡第一次畫某個材質也要準備），
 * 全部試完才真的打開。編好的版本會留著，之後開開關關都不用等
 */
export class LightSwitch {
  private on = false;
  private want = false;
  private compiling = false;
  /** 排隊試畫的東西；沒在試畫是 null */
  private trial: Mesh[] | null = null;

  /** show：把那些燈都變成看得到、看不到 */
  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly show: (on: boolean) => void,
  ) {}

  /** 正在試畫：要繼續畫下一格，不能停 */
  get busy(): boolean {
    return !!this.trial;
  }

  /** instant：還沒開始畫，直接切 */
  set(on: boolean, instant = false): void {
    this.want = on;
    if (instant) this.flip(on);
    else if (on !== this.on && !this.compiling && !this.trial) void this.compile(on);
  }

  /** 每一格真的要畫之前呼叫：試畫幾個，馬上會被真的畫面蓋掉 */
  step(): void {
    if (!this.trial) return;
    const next = !this.on;
    if (this.want !== next)
      this.trial = null; // 反悔了，不用換
    else if (this.trial.length) this.draw(this.trial.splice(0, BATCH), next);
    else this.flip(next);
  }

  private flip(on: boolean): void {
    this.trial = null;
    this.on = on;
    this.show(on);
  }

  private async compile(on: boolean): Promise<void> {
    this.compiling = true;
    this.show(on);
    this.renderer.compile(this.scene, this.camera);
    const trial = this.onePerProgram();
    this.show(this.on);
    const programs = [...(this.renderer.info.programs ?? [])] as unknown as {
      isReady(): boolean;
    }[];
    const until = performance.now() + PATIENCE;
    while (!programs.every((p) => p.isReady()) && performance.now() < until)
      await new Promise((r) => setTimeout(r, 30));
    this.compiling = false;
    if (this.want !== this.on) this.trial = trial;
  }

  /** 每個著色器挑一個用它的東西（幾百種材質，著色器只有幾十個）。剛編完就要挑，那時候記的才是新的那一版 */
  private onePerProgram(): Mesh[] {
    const picked = new Map<string, Mesh>();
    this.scene.traverseVisible((o) => {
      if (o instanceof Light) o.layers.enable(TRIAL_LAYER);
      if (!(o instanceof Mesh)) return;
      const first = Array.isArray(o.material) ? o.material[0] : o.material;
      const { currentProgram } = this.renderer.properties.get(first) as {
        currentProgram?: { id: number };
      };
      if (currentProgram) picked.set(`${currentProgram.id}:${first.side}:${first.transparent}`, o);
    });
    return [...picked.values()];
  }

  private draw(meshes: readonly Mesh[], on: boolean): void {
    const { renderer, camera } = this;
    const { mask } = camera.layers;
    const shadow = renderer.shadowMap.needsUpdate;
    const culled = meshes.map((m) => m.frustumCulled);
    for (const m of meshes) {
      m.layers.enable(TRIAL_LAYER);
      m.frustumCulled = false;
    }
    camera.layers.set(TRIAL_LAYER);
    renderer.shadowMap.needsUpdate = false;
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    this.show(on);
    renderer.render(this.scene, camera);
    this.show(this.on);
    renderer.setScissorTest(false);
    renderer.shadowMap.needsUpdate = shadow;
    camera.layers.mask = mask;
    meshes.forEach((m, i) => {
      m.layers.disable(TRIAL_LAYER);
      m.frustumCulled = culled[i];
    });
  }
}
