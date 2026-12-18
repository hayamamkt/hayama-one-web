import { type Object3D, Vector3 } from 'three';
import { Clips } from './clips';
import { loadMob } from './mob-loader';

/**
 * 石頭怪：平常是島上一顆普通的石頭，出現在隨機的地方。
 * 離牠夠遠的時候才會站起來走路；一靠近就馬上縮回去變成石頭（一二三木頭人）。
 *
 * 模型（/models/mobs/rock.glb）帶四段動畫：stone（裝石頭：身體沉進地裡、手腳和頭收起來）、
 * stand_up、walk、to_stone。
 *
 * 流程：stone →（看的人走遠了）rise → walk →（看的人靠近了）sink → stone。
 * 裝石頭的時候，如果看的人離很遠，隔一陣子會偷偷搬家。
 * 「看的人」：騎車頁是腳踏車，首頁的島是鏡頭
 */
type State = 'stone' | 'rise' | 'walk' | 'sink';

/** 縮放（模型裝石頭時露出地面約 1.5 高，縮成跟海邊的石頭差不多） */
const SCALE = 0.75;
/** 看的人離多遠才敢站起來、多近就變回石頭（中間留一段，才不會一直站起來又坐下） */
const WAKE = 24;
const FREEZE = 17;
/** 走路：多快、離家最遠走多遠 */
const SPEED = 0.6;
const ROAM = 3.5;
/** 搬家：看的人至少離多遠才搬、多久搬一次（秒）、新家至少離看的人多遠 */
const MOVE_FAR = 60;
const MOVE_EVERY = [60, 150];
const MOVE_AWAY = 40;

export class RockMonster {
  private readonly clips: Clips;
  private state: State = 'stone';
  private readonly home = new Vector3();
  private readonly goal = new Vector3();
  private moveIn = rand(MOVE_EVERY);

  private constructor(
    readonly root: Object3D,
    /** 可以出現的地方（地面上的點） */
    private readonly spots: Vector3[],
  ) {
    this.clips = new Clips(root);
    this.clips.play('stone');
    root.scale.setScalar(SCALE);
    this.settle(spots[Math.floor(Math.random() * spots.length)]);
  }

  /** spots 是可以出現的地方；沒有地方或模型載不到就是 null */
  static async load(spots: Vector3[]): Promise<RockMonster | null> {
    if (!spots.length) return null;
    const root = await loadMob('rock').catch((err: unknown) => {
      console.warn('石頭怪沒來', err);
      return null;
    });
    return root && new RockMonster(root, spots);
  }

  /** 正在走路（拍到牠站著的樣子） */
  get awake(): boolean {
    return this.state !== 'stone';
  }

  update(dt: number, viewer: Vector3): void {
    this.clips.update(dt);
    const far = this.root.position.distanceTo(viewer);
    switch (this.state) {
      case 'stone':
        if (far > WAKE) this.go('rise', 'stand_up', false);
        this.moveIn -= dt;
        if (this.moveIn <= 0 && far > MOVE_FAR) this.relocate(viewer);
        break;
      case 'rise':
        if (far < FREEZE) this.go('sink', 'to_stone', false);
        else if (this.clips.done) this.go('walk', 'walk', true);
        break;
      case 'walk':
        if (far < FREEZE) this.go('sink', 'to_stone', false);
        else this.walk(dt);
        break;
      case 'sink':
        if (this.clips.done) this.go('stone', 'stone', true);
        break;
    }
  }

  private go(state: State, clip: string, loop: boolean): void {
    this.state = state;
    // 變回石頭要快（被看到就完了），其他的慢慢淡入
    this.clips.play(clip, loop, state === 'sink' ? 0.05 : 0.25);
  }

  /** 在家附近慢慢走，走到了就換一個目標 */
  private walk(dt: number): void {
    const p = this.root.position;
    const to = this.goal.clone().sub(p).setY(0);
    if (to.length() < 0.2) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * ROAM;
      this.goal.set(this.home.x + Math.cos(a) * r, this.home.y, this.home.z + Math.sin(a) * r);
      return;
    }
    p.addScaledVector(to.normalize(), Math.min(SPEED * dt, to.length()));
    const face = Math.atan2(to.x, to.z);
    const d = Math.atan2(
      Math.sin(face - this.root.rotation.y),
      Math.cos(face - this.root.rotation.y),
    );
    this.root.rotation.y += d * (1 - Math.exp(-dt * 4));
  }

  private relocate(viewer: Vector3): void {
    this.moveIn = rand(MOVE_EVERY);
    const away = this.spots.filter((s) => s.distanceTo(viewer) > MOVE_AWAY);
    if (away.length) this.settle(away[Math.floor(Math.random() * away.length)]);
  }

  private settle(spot: Vector3): void {
    this.home.copy(spot);
    this.goal.copy(spot);
    this.root.position.copy(spot);
    this.root.rotation.y = Math.random() * Math.PI * 2;
  }
}

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}
