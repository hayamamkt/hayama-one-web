import { Mesh, type Object3D, Vector3 } from 'three';
import { Clips } from './clips';
import type { Footing, Rock } from './footing';
import { loadMob } from './mob-loader';

/**
 * 石頭怪：平常是島上一顆普通的石頭，蹲在海邊真的石頭旁邊，隨機挑一顆。
 * 只去平坦、乾的、沒有東西擋的地方（footing.ts），腳下跟著看得到的地面走。
 * 穿的也是跟海邊石頭同一份材質（IslandSkin.dressLikeRocks），裝石頭時連描邊都收起來，混在裡面認不出來。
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
/** 走路：多快、離家最遠走多遠（家在海邊，走太遠會下海） */
const SPEED = 0.6;
const ROAM = 2.5;
/** 裝石頭時的半徑（公尺）；肚子和下巴離地有空隙，往土裡沉這麼多才像埋著的石頭 */
const BODY = 0.7;
const SINK = 0.4;
/** 蹲在真的石頭旁邊：繞石頭找幾個方向、中間隔多遠 */
const TRIES = 12;
const GAPS = [0.1, 0.6, 1.2];
/** 走路換目標時，一次最多試幾個 */
const GOALS = 6;
/** 搬家：看的人至少離多遠才搬、多久搬一次（秒）、新家至少離看的人多遠 */
const MOVE_FAR = 60;
const MOVE_EVERY = [60, 150];
const MOVE_AWAY = 40;
/** 被點到之後裝死多久（秒），再點就重新算 */
const PLAY_DEAD = 9;

export class RockMonster {
  private readonly clips: Clips;
  private state: State = 'stone';
  private readonly home = new Vector3();
  private readonly goal = new Vector3();
  /** 蹲下來時的高度 */
  private seat = 0;
  private moveIn = rand(MOVE_EVERY);
  /** 還要裝死幾秒 */
  private dead = 0;
  /** 描邊（黑色的輪廓線）：真的石頭沒有，裝石頭時收起來 */
  private readonly outlines: Object3D[] = [];

  private constructor(
    readonly root: Object3D,
    /** 可以出現的地方（地面上的點） */
    private readonly spots: readonly Vector3[],
    private readonly footing: Footing,
  ) {
    this.clips = new Clips(root);
    this.clips.play('stone');
    root.traverse((o) => {
      if (o instanceof Mesh && /line$/i.test(o.name)) this.outlines.push(o); // ...Line、...Outline
    });
    this.showOutlines(false);
    root.scale.setScalar(SCALE);
    this.settle(spots[Math.floor(Math.random() * spots.length)]);
  }

  /** others 是島上沒有真的石頭時改去的地方（路邊）。沒有地方可以躲、模型載不到都是 null */
  static async load(
    rocks: readonly Rock[],
    footing: Footing,
    others: readonly Vector3[] = [],
  ): Promise<RockMonster | null> {
    const spots = rocks.length ? besideRocks(rocks, footing) : others;
    if (!spots.length) return null;
    const root = await loadMob('rock').catch((err: unknown) => {
      console.warn('石頭怪沒來', err);
      return null;
    });
    return root && new RockMonster(root, spots, footing);
  }

  /** 正在走路（拍到牠站著的樣子） */
  get awake(): boolean {
    return this.state !== 'stone';
  }

  /** 被點到：站著就馬上變回石頭（true）；已經是石頭就裝死到底（false） */
  poke(): boolean {
    this.dead = PLAY_DEAD;
    if (this.state !== 'rise' && this.state !== 'walk') return false;
    this.go('sink', 'to_stone', false);
    return true;
  }

  update(dt: number, viewer: Vector3): void {
    this.clips.update(dt);
    this.dead -= dt;
    const far = this.root.position.distanceTo(viewer);
    switch (this.state) {
      case 'stone':
        if (far > WAKE && this.dead <= 0) this.go('rise', 'stand_up', false);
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
    this.touchDown(dt);
  }

  /** 腳貼著地：站著踩在中間那一點，蹲下來沉到一圈裡最低的那一點，下坡那邊才不會懸空 */
  private touchDown(dt: number): void {
    const p = this.root.position;
    const up = this.state === 'rise' || this.state === 'walk';
    const low = up ? this.footing.heightAt(p.x, p.z) : this.seat;
    p.y += (low - p.y) * (1 - Math.exp(-dt * 10));
  }

  private rest({ x, y, z }: Vector3): number {
    const low = this.footing.seat(x, z, BODY);
    return low === null ? y : low - SINK;
  }

  private go(state: State, clip: string, loop: boolean): void {
    this.state = state;
    if (state === 'sink') this.seat = this.rest(this.root.position);
    this.showOutlines(state === 'rise' || state === 'walk');
    // 變回石頭要快（被看到就完了），其他的慢慢淡入
    this.clips.play(clip, loop, state === 'sink' ? 0.05 : 0.25);
  }

  /** 在家附近慢慢走，走到了就換一個目標 */
  private walk(dt: number): void {
    const p = this.root.position;
    const to = this.goal.clone().sub(p).setY(0);
    if (to.length() < 0.2) {
      for (let i = 0; i < GOALS; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * ROAM;
        this.goal.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        if (this.footing.clear(p, this.goal, BODY)) return;
      }
      this.goal.copy(p); // 四面都不能走，下一格再試
      return;
    }
    const step = Math.min(SPEED * dt, to.length());
    p.addScaledVector(to.normalize(), step);
    const face = Math.atan2(to.x, to.z);
    const d = Math.atan2(
      Math.sin(face - this.root.rotation.y),
      Math.cos(face - this.root.rotation.y),
    );
    this.root.rotation.y += d * (1 - Math.exp(-dt * 4));
  }

  private showOutlines(show: boolean): void {
    for (const o of this.outlines) o.visible = show;
  }

  private relocate(viewer: Vector3): void {
    this.moveIn = rand(MOVE_EVERY);
    const away = this.spots.filter((s) => s.distanceTo(viewer) > MOVE_AWAY);
    if (away.length) this.settle(away[Math.floor(Math.random() * away.length)]);
  }

  private settle(spot: Vector3): void {
    this.home.copy(spot);
    this.goal.copy(spot);
    this.seat = this.rest(spot);
    this.root.position.copy(spot).setY(this.seat);
    this.root.rotation.y = Math.random() * Math.PI * 2;
  }
}

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}

/** 躲在真的石頭旁邊：每顆石頭繞一圈、由近到遠找，站得下的都算 */
function besideRocks(rocks: readonly Rock[], footing: Footing): Vector3[] {
  const spots: Vector3[] = [];
  for (const { at, r } of rocks)
    for (let i = 0; i < TRIES; i++) {
      const a = (i / TRIES) * Math.PI * 2;
      for (const gap of GAPS) {
        const d = r + BODY + gap;
        const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
        const y = footing.seat(x, z, BODY);
        if (y === null) continue;
        spots.push(new Vector3(x, y, z));
        break;
      }
    }
  return spots;
}
