import { MathUtils, type Object3D, Vector3 } from 'three';
import type { Footing } from '../../../shared/three/footing';
import { fitHeight, loadMob } from '../../../shared/three/mob-loader';
import { Duck } from './duck';
import type { Candidate } from './photo-facts';
import type { FloorAt } from './ring-road';
import type { RoadNet } from './road';
import { SlimeKing } from './slime-king';

/**
 * 騎車時島上的史萊姆：隨機在路邊冒出來，跳來跳去逛一陣子，再縮回地底，換個地方出現。
 * 拍照時靠近的史萊姆會轉過來看鏡頭（入鏡加分，當主角也加分）。
 *
 * 會出現的地方：沿著路每隔一段，往路的左邊或右邊走幾步，挑一塊站得下的地面（footing.ts）；
 * 地面跟路差太多就不算。閒逛時也只往站得下的地方走。出現時挑離腳踏車不太遠、也不會貼在臉上的地方。
 *
 * 大量發生（rush）的時候：一次一大群，都擠在腳踏車附近，躲一下就又冒出來。
 * 大噗溜王（slime-king.ts）也只在這時候來，其他時間不會出現。牠出來遊行的時候，所有史萊姆（躲著的也冒出來）排成一列跟在牠後面；
 * 牠繞完島縮回去，大家就地解散，待一下就縮回去，再到草地上冒出來。
 */

/** 島上同時有幾隻（大量發生時幾隻）、多高（世界單位，1 大約 1.2 公尺） */
const COUNT = 4;
const RUSH_COUNT = 18;
const HEIGHT = 1.1;
/** 每隔多遠找一個可以出現的地方、離路邊幾步 */
const STEP = 12;
const SIDE = [3.5, 6.5];
/** 每一處試幾個位置；身體的半徑、腳下最多斜多少（公尺） */
const SPOTS = 8;
const BODY = 0.5;
const SLOPE = 0.45;
/** 冒出來的地方：離腳踏車至少這麼遠、最多這麼遠（找不到就隨便） */
const NEAR = 10;
const FAR = 110;
/** 大量發生時：離腳踏車最近、最遠多遠，兩隻至少隔多遠（平常 8） */
const RUSH_NEAR = 4;
const RUSH_FAR = 30;
const RUSH_GAP = 3.5;
/** 逛多久、躲多久、遊行解散後再待多久（秒）；大量發生時躲一下就又冒出來 */
const STAY = [25, 50];
const HIDE = [4, 14];
const LINGER = [1, 6];
const RUSH_HIDE = [1, 3];
/** 冒出來、縮回去要幾秒；逛的時候離出生點最遠多遠、走多快 */
const POP = 0.5;
const ROAM = 2.5;
const SPEED = 0.7;
/** 拍照時多近的會轉過來看鏡頭 */
const LOOK = 30;
/** 被點到：蹦起來幾秒、多高 */
const POKE_TIME = 0.8;
const POKE_HOP = 0.9;
/** 跟大噗溜王遊行：隊伍裡隔多遠、落後時最快多快追上 */
const PARADE_GAP = 2;
const CATCH_UP = 4;
/** 離隊伍這麼近才用跳的加入；再遠就鑽進地底，到隊伍裡再冒出來，不從草地和房子中間穿過去 */
const JOIN = 6;
/** 遊行時離騎士或鏡頭多近就躲進地底讓路 */
const ROOM = 2;

/** (x, z) 離不能去的區域不到 room 公尺 */
type Closed = (x: number, z: number, room: number) => boolean;

type State = 'hidden' | 'up' | 'roam' | 'down' | 'parade';

interface Slime {
  root: Object3D;
  state: State;
  /** 這個狀態還剩幾秒 */
  left: number;
  home: Vector3;
  /** 逛到哪、往哪走 */
  at: Vector3;
  goal: Vector3;
  heading: number;
  /** 跳的節奏錯開 */
  phase: number;
  /** 被點到以後蹦起來，還剩幾秒 */
  poked: number;
  /** 遊行時遇到騎士：躲進地底讓路 */
  duck: Duck;
}

export class RideSlimes {
  private readonly slimes: Slime[] = [];
  private readonly scale: number;

  private constructor(
    model: Object3D,
    private readonly spawns: Vector3[],
    /** 史萊姆大量發生中 */
    readonly rush: boolean,
    private readonly king: SlimeKing | null,
    private readonly footing: Footing,
  ) {
    this.scale = fitHeight(model, HEIGHT);
    for (let i = 0; i < (rush ? RUSH_COUNT : COUNT); i++) {
      const root = i ? model.clone(true) : model;
      root.visible = false;
      this.slimes.push({
        root,
        state: 'hidden',
        left: (rush ? 0.4 : 3) * i + Math.random() * 3, // 剛上岸時一隻一隻冒出來
        home: new Vector3(),
        at: new Vector3(),
        goal: new Vector3(),
        heading: 0,
        phase: Math.random() * 10,
        poked: 0,
        duck: new Duck(ROOM),
      });
    }
  }

  /** closed 是不能去的區域。找好可以出現的地方、載入模型。找不到地方（或模型載不到）就是 null，島上沒有史萊姆 */
  static async load(
    net: RoadNet,
    footing: Footing,
    floor: FloorAt,
    rush = false,
    closed: Closed = () => false,
  ): Promise<RideSlimes | null> {
    const spawns = findSpawns(net, footing, rush ? 2 : 1).filter((p) => !closed(p.x, p.z, ROAM));
    if (!spawns.length) return null;
    try {
      const [model, king] = await Promise.all([
        loadMob('slime'),
        rush ? SlimeKing.load(net, floor) : null, // 大噗溜王只在大量發生的時段來
      ]);
      return new RideSlimes(model, spawns, rush, king, footing);
    } catch (err) {
      console.warn('史萊姆載不到', err);
      return null;
    }
  }

  get objects(): Object3D[] {
    return [...this.slimes.map((s) => s.root), ...(this.king ? [this.king.root] : [])];
  }

  /**
   * 每一格。bike 是腳踏車、camera 是鏡頭的位置（遊行讓路用）；eye 是拍照時鏡頭的位置（null 是沒在拍）
   */
  update(
    t: number,
    dt: number,
    bike: Vector3,
    camera: Vector3,
    eye: Vector3 | null,
    animate: boolean,
  ): void {
    this.king?.update(dt, bike, camera, animate);
    if (this.king?.marching) this.parade(this.king);
    for (const s of this.slimes) {
      s.left -= dt;
      if (s.state === 'parade') s.duck.update(dt, s.at, bike, camera);
      else s.duck.rise(dt);
      if (s.state === 'parade') {
        // 解散：在路上跳一跳就縮回去，到草地上再冒出來
        if (!this.king?.marching) [s.state, s.left, s.home] = ['roam', rand(LINGER), s.at.clone()];
        this.move(s, t, dt, eye, animate);
        continue;
      }
      if (s.state === 'hidden') {
        if (s.left <= 0) this.appear(s, bike);
        continue;
      }
      if (s.state === 'up' && s.left <= 0) [s.state, s.left] = ['roam', rand(STAY)];
      else if (s.state === 'roam' && s.left <= 0) [s.state, s.left] = ['down', POP];
      else if (s.state === 'down' && s.left <= 0) {
        [s.state, s.left] = ['hidden', rand(this.rush ? RUSH_HIDE : HIDE)];
        s.root.visible = false;
        continue;
      }
      this.move(s, t, dt, eye, animate);
    }
  }

  /** 點得到的：完整冒出來的那幾隻 */
  get awake(): Object3D[] {
    return this.slimes.filter((s) => s.state === 'roam' || s.state === 'parade').map((s) => s.root);
  }

  /** 點了這一隻：蹦一下 */
  poke(root: Object3D): void {
    const s = this.slimes.find((o) => o.root === root);
    if (s) s.poked = POKE_TIME;
  }

  /** 拍照時入鏡的候選：看得到的史萊姆（大噗溜王也是史萊姆，另外帶 id，有自己的名字和評語） */
  candidates(): Candidate[] {
    const list: Candidate[] = this.slimes
      .filter((s) => s.root.visible && s.state !== 'down' && !s.duck.hidden)
      .map((s) => ({ kind: 'slime', parts: [s.root] }));
    if (this.king?.visible) list.push({ kind: 'slime', id: 'slime_king', parts: [this.king.root] });
    return list;
  }

  /**
   * 大噗溜王在遊行：每隻史萊姆排到牠後面（第 n 隻在後面 n 格），躲著的直接在隊伍裡冒出來。
   * 正在縮回去的等牠縮完再說
   */
  private parade(king: SlimeKing): void {
    let rank = 0;
    for (const s of this.slimes) {
      if (s.state === 'down') continue;
      const [spot] = king.route.at(king.at - PARADE_GAP * (rank + 1.5));
      rank++;
      s.goal.copy(spot);
      if (s.state === 'parade') continue;
      if (s.state === 'hidden') {
        s.at.copy(spot);
        s.root.visible = true;
        [s.state, s.left] = ['up', POP];
        continue;
      }
      if (s.state !== 'roam') continue;
      if (s.at.distanceTo(spot) < JOIN) s.state = 'parade';
      else [s.state, s.left] = ['down', POP];
    }
  }

  private appear(s: Slime, bike: Vector3): void {
    const busy = this.slimes.filter((o) => o !== s && o.state !== 'hidden').map((o) => o.home);
    const near = this.rush ? RUSH_NEAR : NEAR;
    const far = this.rush ? RUSH_FAR : FAR;
    const gap = this.rush ? RUSH_GAP : 8;
    const ok = this.spawns.filter((p) => {
      const d = p.distanceTo(bike);
      return d > near && d < far && busy.every((b) => b.distanceTo(p) > gap);
    });
    const pool = ok.length ? ok : this.spawns;
    s.home.copy(pool[Math.floor(Math.random() * pool.length)]);
    s.at.copy(s.home);
    s.goal.copy(s.home);
    s.heading = Math.random() * Math.PI * 2;
    s.state = 'up';
    s.left = POP;
    s.root.visible = true;
  }

  private move(s: Slime, t: number, dt: number, eye: Vector3 | null, animate: boolean): void {
    // 冒出來、縮回去：從地底長出來
    const grow = s.state === 'up' ? 1 - s.left / POP : s.state === 'down' ? s.left / POP : 1;
    const g = MathUtils.smoothstep(grow, 0, 1) * s.duck.shown;
    const watching = eye && s.at.distanceTo(eye) < LOOK;

    if (animate && s.state === 'parade') {
      // 跟隊：往隊伍裡自己的位置跳，落後就跳快一點（拍照時也不停，遊行比較重要）
      const to = s.goal.clone().sub(s.at);
      const step = Math.min(to.length(), Math.max(SPEED, to.length()) * dt, CATCH_UP * dt);
      if (to.lengthSq() > 1e-4) {
        s.at.addScaledVector(to.normalize(), step);
        s.heading = lerpAngle(s.heading, Math.atan2(to.x, to.z), 1 - Math.exp(-dt * 6));
      }
    } else if (animate && s.state === 'roam' && !watching) {
      // 在出生點附近閒逛：走到目標就換一個
      if (Math.hypot(s.at.x - s.goal.x, s.at.z - s.goal.z) < 0.2) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * ROAM;
        s.goal.set(s.home.x + Math.cos(a) * r, 0, s.home.z + Math.sin(a) * r);
        if (!this.footing.clear(s.at, s.goal, BODY, SLOPE)) s.goal.copy(s.at); // 不能去，下一格再換
      }
      const to = s.goal.clone().sub(s.at).setY(0);
      const far = to.length();
      if (far > 1e-3) {
        s.at.addScaledVector(to, Math.min(SPEED * dt, far) / far);
        s.at.y = this.footing.heightAt(s.at.x, s.at.z); // 上下坡跟著地面走
        s.heading = lerpAngle(s.heading, Math.atan2(to.x, to.z), 1 - Math.exp(-dt * 6));
      }
    }
    if (watching && s.state !== 'parade') {
      const face = Math.atan2(eye.x - s.at.x, eye.z - s.at.z);
      s.heading = lerpAngle(s.heading, face, 1 - Math.exp(-dt * 5));
    }

    // 一跳一跳（看鏡頭時跳得比較開心）
    const beat = animate ? Math.abs(Math.sin(t * (watching ? 4.5 : 3.2) + s.phase)) : 0;
    s.poked = Math.max(0, s.poked - dt);
    const leap = animate ? Math.sin((Math.PI * s.poked) / POKE_TIME) * POKE_HOP : 0;
    const hop = Math.max(beat * (watching ? 0.5 : 0.3), leap) * g;
    s.root.position.set(s.at.x, s.at.y + hop - (1 - g) * HEIGHT, s.at.z);
    s.root.rotation.y = s.heading;
    const squash = 1 - beat;
    const wide = 1 + squash * 0.12;
    const tall = 0.88 + (1 - squash) * 0.16;
    s.root.scale.set(this.scale * wide * g, this.scale * tall * g, this.scale * wide * g);
  }
}

/**
 * 沿著路找站得下的地方；dense 是每段路兩邊各找幾個（大量發生時多找一些）。
 * 石頭怪也用這裡找的地方（路邊的草地）
 */
export function findSpawns(net: RoadNet, footing: Footing, dense: number): Vector3[] {
  const out: Vector3[] = [];
  for (const edge of net.edges) {
    for (let s = STEP / 2 / dense; s < edge.length; s += STEP / dense) {
      const [x, y, z] = edge.at(s);
      const [nx, , nz] = edge.at(Math.min(edge.length, s + 0.5));
      const len = Math.hypot(nx - x, nz - z) || 1;
      for (let i = 0; i < SPOTS; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const d = MathUtils.lerp(SIDE[0], SIDE[1], Math.random()) * side;
        // 路的方向轉 90 度就是路邊
        const px = x + (-(nz - z) / len) * d;
        const pz = z + ((nx - x) / len) * d;
        const top = footing.heightAt(px, pz);
        if (Math.abs(top - y) > 1.5 || footing.seat(px, pz, BODY, SLOPE) === null) continue;
        out.push(new Vector3(px, top, pz));
        break;
      }
    }
  }
  return out;
}

function rand([lo, hi]: number[]): number {
  return lo + Math.random() * (hi - lo);
}

function lerpAngle(a: number, b: number, k: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * k;
}
