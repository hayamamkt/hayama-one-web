import type { Euler, Object3D } from 'three';

/**
 * 島上的風：向日葵、稻草人、大樹跟著同一陣風擺動。
 * 風從左（-x）往右吹，越右邊的越晚擺到，整片花田看起來像一波一波的。
 * 物件的原點都在底部，所以轉動就是「從根部彎」。
 */
interface Swayer {
  obj: Object3D;
  base: Euler;
  /** 有的話：花盤，會比莖多點一點頭 */
  head?: { obj: Object3D; base: Euler };
  /** 多容易被吹動（莖 1、稻草人的木樁很硬） */
  give: number;
  phase: number;
}

export class Wind {
  private readonly swayers: Swayer[] = [];

  /** 向日葵：莖是 sunflower_<n>，花盤是它的子物件 */
  addSunflower(stem: Object3D): void {
    const head = stem.children[0];
    this.add(stem, 1, head);
  }

  addStiff(obj: Object3D): void {
    this.add(obj, 0.25);
  }

  /** 大樹：很高，只能晃一點點，不然樹冠會掃到房子 */
  addTree(obj: Object3D): void {
    this.add(obj, 0.08);
  }

  update(t: number): void {
    // 風的強弱慢慢變化，偶爾來一陣比較大的
    const gust = 0.65 + 0.25 * Math.sin(t * 0.45) + 0.15 * Math.sin(t * 1.3 + 1);
    for (const s of this.swayers) {
      const wave = Math.sin(t * 1.8 - s.phase);
      const lean = s.give * gust * (0.07 + 0.05 * wave);
      s.obj.rotation.z = s.base.z - lean;
      s.obj.rotation.x = s.base.x + s.give * 0.025 * Math.sin(t * 1.3 - s.phase * 1.7);
      if (s.head) {
        s.head.obj.rotation.x = s.head.base.x + gust * 0.12 * Math.sin(t * 2.2 - s.phase);
        s.head.obj.rotation.z = s.head.base.z - lean * 0.8;
      }
    }
  }

  private add(obj: Object3D, give: number, head?: Object3D): void {
    const p = obj.getWorldPosition(obj.position.clone());
    this.swayers.push({
      obj,
      base: obj.rotation.clone(),
      head: head && { obj: head, base: head.rotation.clone() },
      give,
      phase: p.x * 0.5 + p.z * 0.15,
    });
  }
}
