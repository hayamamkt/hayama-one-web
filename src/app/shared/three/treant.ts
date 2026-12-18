import { type Object3D, Vector3 } from 'three';
import { Clips } from './clips';
import { loadMob } from './mob-loader';

/**
 * 小樹精：躲在「葉山的部屋」後面那棵大樹（bigtree）的背後，偶爾探頭出來偷看部屋。
 * 模型（/models/mobs/treant.glb）帶 idle、peek 兩段動畫：平常放 idle，隔一陣子放一次 peek。
 *
 * 站的位置：樹幹的另一邊（從部屋看過去被樹幹擋住），臉朝部屋。
 * 首頁的島和騎車頁共用（同一個 island.glb）；別的島沒有 bigtree，就沒有小樹精
 */
/** 多高（island.glb 的單位，騎車頁的史萊姆 1.1）：身體比樹幹窄，躲得住 */
const HEIGHT = 2.2;
/** 模型站直多高 */
const MODEL_HEIGHT = 2.74;
/** 大樹樹幹底部的半徑（量 island.glb 的樹幹網格），再往外站一點 */
const TRUNK = 1.4;
const GAP = 0.35;
/** 多久探頭一次（秒） */
const PEEK_EVERY = [5, 12];

export class Treant {
  private readonly clips: Clips;
  private wait = rand(PEEK_EVERY);

  private constructor(readonly root: Object3D) {
    this.clips = new Clips(root);
    this.clips.play('idle');
  }

  /**
   * 放在 island 裡那棵大樹的背後、偷看部屋。找不到樹、部屋或模型就是 null
   */
  static async load(island: Object3D): Promise<Treant | null> {
    const tree = island.getObjectByName('bigtree');
    const room = island.getObjectByName('bld_blog');
    if (!tree || !room) return null;
    const root = await loadMob('treant').catch((err: unknown) => {
      console.warn('小樹精沒來', err);
      return null;
    });
    if (!root) return null;
    const trunk = tree.getWorldPosition(new Vector3());
    const look = room.getWorldPosition(new Vector3()).sub(trunk).setY(0).normalize();
    root.scale.setScalar(HEIGHT / MODEL_HEIGHT);
    root.position.copy(trunk).addScaledVector(look, -(TRUNK + GAP));
    root.rotation.y = Math.atan2(look.x, look.z);
    return new Treant(root);
  }

  update(dt: number): void {
    this.clips.update(dt);
    if (this.clips.playing === 'peek') {
      if (this.clips.done) this.clips.play('idle', true, 0.5);
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = rand(PEEK_EVERY);
    this.clips.play('peek', false, 0.4);
  }
}

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}
