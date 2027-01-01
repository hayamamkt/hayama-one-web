import { type AnimationAction, AnimationMixer, LoopOnce, LoopRepeat, type Object3D } from 'three';

/**
 * 美術模型帶的動畫（loadMob 放在 root.animations）：用名字換段、交叉淡入，放一次的會停在最後一格。
 * 島民（大噗溜王、石頭怪、小樹精）共用
 */
export class Clips {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private current: AnimationAction | null = null;

  constructor(root: Object3D) {
    this.mixer = new AnimationMixer(root);
    for (const clip of root.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
  }

  /** 正在放哪一段 */
  get playing(): string | null {
    return this.current?.getClip().name ?? null;
  }

  /** 放一次的那段放完了沒（重複放的永遠沒放完） */
  get done(): boolean {
    const a = this.current;
    return !a || (a.loop === LoopOnce && a.time >= a.getClip().duration);
  }

  /** 換一段（已經在放就不重來）；fade 秒數交叉淡入 */
  play(name: string, loop = true, fade = 0.25): void {
    const next = this.actions.get(name);
    if (!next || next === this.current) return;
    next.reset().setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = true;
    next.play();
    if (this.current) next.crossFadeFrom(this.current, fade, false);
    this.current = next;
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  /** 放一次，已經在放也從頭來 */
  restart(name: string, fade = 0.15): void {
    if (this.playing !== name) return this.play(name, false, fade);
    this.current!.reset().setLoop(LoopOnce, 1).play();
  }

  /** 播放快慢（1 是原速） */
  set speed(k: number) {
    this.mixer.timeScale = k;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }
}
