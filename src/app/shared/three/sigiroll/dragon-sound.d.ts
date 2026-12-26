import type { Camera, Vector3 } from 'three';

/** 龍的聲音，全部當場合成（六夏專案交接的程式，照原樣放；要改去那邊改） */
export class DragonSound {
  /** near：這麼近以內最大聲；out：網站的總音量，接上去就跟著一起調、一起靜音 */
  constructor(camera: Camera, options?: { volume?: number; near?: number; out?: AudioNode });
  unlock(): void;
  play(name: string, at: Vector3, k?: number, rate?: number): (() => void) | undefined;
}
