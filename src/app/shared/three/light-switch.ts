import type { Camera, Scene, WebGLRenderer } from 'three';

/** 著色器最多等多久（毫秒）：驅動程式一直不回報就算了，直接開 */
const PATIENCE = 8000;

/**
 * 場景裡的燈（路燈、招牌、車燈）的總開關。
 *
 * 看得到的燈多一盞、少一盞，Three.js 就要把全部材質的著色器重編一次；直接打開，畫面會凍住。
 * 這裡先讓顯示卡在背景把「有燈的版本」編好，再真的打開；編好的版本會留著，之後開開關關都不用等
 */
export class LightSwitch {
  private on = false;
  private want = false;
  private busy = false;

  /** show：把那些燈都變成看得到、看不到；changed：真的換過去了（要重畫） */
  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly show: (on: boolean) => void,
    private readonly changed: () => void = () => undefined,
  ) {}

  /** instant：還沒開始畫（或不演動畫），直接切 */
  set(on: boolean, instant = false): void {
    this.want = on;
    if (instant) this.flip(on);
    else if (on !== this.on && !this.busy) void this.prepare();
  }

  private flip(on: boolean): void {
    this.on = on;
    this.show(on);
    this.changed();
  }

  private async prepare(): Promise<void> {
    this.busy = true;
    while (this.want !== this.on) {
      const next = this.want;
      this.show(next);
      this.renderer.compile(this.scene, this.camera);
      this.show(this.on);
      await this.compiled();
      if (this.want === next) this.flip(next);
    }
    this.busy = false;
  }

  /** 等到全部著色器都編好 */
  private async compiled(): Promise<void> {
    const programs = [...(this.renderer.info.programs ?? [])] as unknown as {
      isReady(): boolean;
    }[];
    const until = performance.now() + PATIENCE;
    while (!programs.every((p) => p.isReady()) && performance.now() < until)
      await new Promise((r) => setTimeout(r, 30));
  }
}
