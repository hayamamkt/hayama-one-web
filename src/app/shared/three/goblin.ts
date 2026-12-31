import { Group, MathUtils, type Object3D, Vector3 } from 'three';
import type { BonePile } from './bone-pile';
import { BURROW_R, type Hole, type Tunnel } from './burrow';
import { Clips } from './clips';
import { fitHeight, loadMob } from './mob-loader';
import type { NavGrid, Spot } from './nav-grid';

/**
 * 哥布林：白天在島上到處亂走，晚上回塔邊睡覺。塔底下的骨頭堆滿了，牠就跑過去一把一把清掉，
 * 扛著鑽進塔邊的地道，從小舖旁邊的洞口冒出來，一把一把丟給摳摳，再鑽回來繼續亂走。
 *
 * 走的路線從 NavGrid 找，不會穿過樹、建築和水；過馬路前會等車，有人站在前面就停下來。
 * 首頁的島和騎車頁共用。
 *
 * 模型（/models/mobs/goblin.glb）的約定：原點在腳底、臉朝 +Z，高度隨意（會縮放到 HEIGHT）。
 * 動畫：idle、walk、run、scoop（彎腰撈一把）、give（從背上抓一把往前丟）、startle（嚇一跳）、sleep。少了哪一段就用 STAND_IN 的代替。
 * 背上掛骨頭的地方是空節點 Carry，沒有就掛在背後。換模型只要換檔案；腳會滑就調 STRIDE
 */
type State = 'idle' | 'walk' | 'scoop' | 'dive' | 'under' | 'climb' | 'give' | 'startle' | 'sleep';

/** 多高（公尺）：比噗溜高一點，比小樹精矮 */
const HEIGHT = 1.5;
/** 走、跑多快（公尺／秒）；播放一輪 walk、run 時腳跨多遠（公尺），動畫快慢照這個算 */
const WALK = 1.05;
const RUN = 2.7;
const STRIDE = { walk: 0.9, run: 1.5 };
/** 沒有這段動畫時用哪一段 */
const STAND_IN: Record<string, string> = {
  run: 'walk',
  scoop: 'startle',
  give: 'scoop',
  startle: 'idle',
  sleep: 'idle',
};
/** 休息多久、每次走多遠；離塔最遠走到哪（公尺） */
const REST = [2.5, 6];
const TRIP = [10, 32];
const RANGE = 75;
/** 撈一把幾秒、撈到第幾秒骨頭才到手 */
const SCOOP = 1.5;
const GRAB = 0.8;
/** 丟一把給摳摳幾秒、第幾秒出手；骨頭飛多久、飛多高（公尺） */
const GIVE = 0.8;
const THROW = 0.4;
const FLIGHT = 0.5;
const ARC = 0.3;
/** 跳進洞裡幾秒、在地底走幾秒、從另一頭爬出來幾秒 */
const DIVE = 0.8;
const UNDER = 4;
const CLIMB = 1.7;
/** 進出洞口：跳多高、沉多深（公尺），前後幾成的時間在跳，探頭時露出多少，鑽洞時縮到多瘦 */
const LEAP = 0.55;
const DEPTH = 1.9;
const JUMPING = 0.5;
const PEEK = 1.1;
const SLIM = 0.55;
/** 嚇一跳：幾秒、跳多高 */
const STARTLE = 0.9;
const HOP = 0.45;
/** 睡著被點到，翻身幾秒 */
const ROLL = 1.4;
/** 前面這麼近有人就停下來；等太久就換個方向。過馬路前，車子在這麼近以內就等 */
const PERSONAL = 1.7;
const PATIENCE = 2.5;
const TRAFFIC = 11;
/** 站在離骨堆中心多遠的地方撈 */
const REACH = 1.7;

/** 這些時候被點到不會停下來 */
const TUNNELING: ReadonlySet<State> = new Set(['dive', 'under', 'climb', 'give']);

export interface GoblinWorld {
  grid: NavGrid;
  pile: BonePile;
  tunnel: Tunnel;
  /** 骨頭送到摳摳手上了 */
  onDeliver?: () => void;
  /** 現在在哪裡會撞到的人：腳踏車、別的怪物 */
  others: () => readonly Vector3[];
  /** 腳踏車（首頁沒有） */
  bike?: () => Vector3 | null;
}

export class Goblin {
  readonly root = new Group();
  private readonly clips: Clips;
  private readonly bundle = new Group();
  private readonly bed: Spot;
  private readonly places: Spot[];
  private state: State = 'idle';
  private left = 1;
  /** 接下來要走的轉角；走到了做什麼 */
  private route: Spot[] = [];
  private then: State = 'idle';
  private hurry = false;
  private waited = 0;
  /** 手上的工作：清骨堆、送去給摳摳、鑽回來。做完才會睡覺、閒晃 */
  private chore: 'clean' | 'deliver' | 'return' | null = null;
  /** 這次撈的到手了沒（或丟出去了沒）、背上幾把 */
  private grabbed = false;
  private carrying = 0;
  /** 要從哪個洞口出來 */
  private exit: Hole;
  /** 跳起來的地方 */
  private readonly takeoff = new Vector3();
  /** 丟在半空中的那一把，飛了幾秒 */
  private readonly tossed = new Group();
  private airtime = Infinity;
  /** 被嚇到之前在做什麼 */
  private before: { state: State; left: number } | null = null;
  private rolling = 0;
  private yaw = 0;
  private lookAt: number | null = null;

  constructor(
    private readonly model: Object3D,
    private readonly world: GoblinWorld,
    private night: boolean,
  ) {
    this.root.add(model);
    fitHeight(model, HEIGHT);
    this.clips = new Clips(model);
    const { grid, pile, tunnel } = world;
    grid.fence(...tunnel.tower.at, BURROW_R);
    this.exit = tunnel.tower;
    // 床鋪在骨堆旁邊；能去的地方就是從床鋪走得到的地方
    const [x, z] = [pile.at.x, pile.at.z];
    this.bed = grid.nearest(x + 2.6, z - 0.4, 12) ?? [x, z];
    this.places = grid.reach(this.bed).filter(([a, b]) => Math.hypot(a - x, b - z) < RANGE);
    this.hangBundle();
    this.tossed.visible = false;
    this.root.add(this.tossed);
    this.settle();
  }

  /** 模型載不到、或床鋪旁邊沒地方走就是 null */
  static async load(world: GoblinWorld, night: () => boolean): Promise<Goblin | null> {
    const model = await loadMob('goblin').catch((err: unknown) => {
      console.warn('哥布林沒來', err);
      return null;
    });
    const goblin = model && new Goblin(model, world, night());
    return goblin?.places.length ? goblin : null;
  }

  get asleep(): boolean {
    return this.state === 'sleep';
  }

  /** 在地道裡，看不到 */
  get hidden(): boolean {
    return this.state === 'under';
  }

  /** 正在清骨頭，或送骨頭的路上 */
  get busy(): boolean {
    return !!this.chore;
  }

  /** 天黑就走回去睡、天亮起床；instant 是不演，直接就定位 */
  setNight(night: boolean, instant = false): void {
    if (night === this.night) return;
    this.night = night;
    if (instant) this.settle();
    else if (night && this.state === 'walk' && !this.chore) this.goHome();
  }

  /** 被點到：嚇得跳起來，看著你，然後溜走（true）；睡著了只會翻身（false） */
  poke(viewer: Vector3): boolean {
    if (this.asleep) {
      if (this.rolling <= 0) this.rolling = ROLL;
      return false;
    }
    if (TUNNELING.has(this.state)) return true; // 正在鑽洞、交貨，不理你
    if (this.state !== 'startle') this.before = { state: this.state, left: this.left };
    const p = this.root.position;
    this.lookAt = Math.atan2(viewer.x - p.x, viewer.z - p.z);
    this.go('startle', STARTLE);
    this.play('startle', false, 0.08);
    return true;
  }

  update(dt: number): void {
    this.clips.update(dt);
    this.left -= dt;
    switch (this.state) {
      case 'idle':
        if (this.left <= 0) this.decide();
        break;
      case 'walk':
        this.walk(dt);
        break;
      case 'scoop':
        this.scoop();
        break;
      case 'dive':
        this.dive();
        break;
      case 'under':
        this.crawl();
        break;
      case 'climb':
        this.climb();
        break;
      case 'give':
        this.give();
        break;
      case 'startle':
        this.jump();
        break;
      case 'sleep':
        this.doze(dt);
        break;
    }
    const goal = this.lookAt ?? this.yaw;
    const turn = Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw));
    this.yaw += turn * (1 - Math.exp(-dt * 9));
    this.root.rotation.y = this.yaw;
    this.flyBone(dt);
  }

  // ---- 決定做什麼 ----

  private decide(): void {
    if (!this.chore && !this.night && this.world.pile.full) this.chore = 'clean';
    if (this.chore === 'clean') this.goClean();
    else if (this.chore === 'deliver') this.goTunnel();
    else if (this.chore === 'return') this.enter(this.world.tunnel.shop);
    else if (this.night) this.goHome();
    else this.wander(TRIP);
  }

  private wander([near, far]: readonly number[]): void {
    const p = this.root.position;
    for (let i = 0; i < 12; i++) {
      const to = this.places[Math.floor(Math.random() * this.places.length)];
      const d = Math.hypot(to[0] - p.x, to[1] - p.z);
      if (d > near && d < far && this.head(to, 'idle', false)) return;
    }
    this.rest();
  }

  private goHome(): void {
    if (!this.head(this.bed, 'sleep', false)) this.lie();
  }

  private goClean(): void {
    const { at } = this.world.pile;
    const spot = this.beside(at.x, at.z, REACH);
    if (!spot || !this.head(spot, 'scoop', true)) this.rest();
  }

  private goTunnel(): void {
    const [x, z] = this.world.tunnel.tower.at;
    const spot = this.beside(x, z, BURROW_R + 0.4);
    if (!spot || !this.head(spot, 'dive', false)) this.rest();
  }

  /** (x, z) 旁邊 reach 公尺、靠自己這一邊，站得下的地方 */
  private beside(x: number, z: number, reach: number): Spot | null {
    const p = this.root.position;
    const d = Math.hypot(p.x - x, p.z - z) || 1;
    const k = reach / d;
    return this.world.grid.nearest(x + (p.x - x) * k, z + (p.z - z) * k, 4);
  }

  /** 出發去 to，到了就做 then；走不到回傳 false */
  private head(to: Spot, then: State, hurry: boolean): boolean {
    const p = this.root.position;
    const route = this.world.grid.path([p.x, p.z], to);
    if (!route) return false;
    [this.route, this.then, this.hurry, this.waited] = [route, then, hurry, 0];
    this.go('walk', Infinity);
    this.stride();
    return true;
  }

  private arrive(): void {
    if (this.then === 'sleep') this.lie();
    else if (this.then === 'scoop') this.reach();
    else if (this.then === 'dive') this.enter(this.world.tunnel.tower);
    else this.rest();
  }

  private rest(): void {
    this.go('idle', MathUtils.lerp(REST[0], REST[1], Math.random()));
    this.play('idle');
  }

  private lie(): void {
    this.go('sleep', Infinity);
    this.play('sleep', true, 0.6);
  }

  private go(state: State, left: number): void {
    [this.state, this.left] = [state, left];
    if (state !== 'startle') this.lookAt = null;
  }

  // ---- 走路 ----

  private walk(dt: number): void {
    const p = this.root.position;
    const next = this.route[0];
    if (!next) return this.arrive();
    const [dx, dz] = [next[0] - p.x, next[1] - p.z];
    const gap = Math.hypot(dx, dz);
    if (gap > 0.01) this.lookAt = Math.atan2(dx, dz);
    if (this.mustWait(dx / (gap || 1), dz / (gap || 1))) {
      this.play('idle');
      this.waited += dt;
      if (this.waited > PATIENCE) this.detour();
      return;
    }
    if (this.waited) {
      this.waited = 0;
      this.stride();
    }
    const step = Math.min(gap, this.speed * dt);
    if (gap > 0) this.stand(p.x + (dx / gap) * step, p.z + (dz / gap) * step);
    if (step === gap) this.route.shift();
  }

  private get speed(): number {
    return this.hurry ? RUN : WALK;
  }

  private stride(): void {
    const clip = this.hurry ? 'run' : 'walk';
    this.play(clip, true, 0.2, this.speed / STRIDE[clip]);
  }

  /** 前面有人，或正要踏上馬路而車子很近 */
  private mustWait(dx: number, dz: number): boolean {
    const p = this.root.position;
    const { grid, others, bike } = this.world;
    for (const o of others()) {
      const [ox, oz] = [o.x - p.x, o.z - p.z];
      const d = Math.hypot(ox, oz);
      if (d < PERSONAL && ox * dx + oz * dz > 0) return true;
    }
    const car = bike?.();
    if (!car || grid.isRoad(p.x, p.z)) return false; // 已經在路上就趕快過
    return grid.isRoad(p.x + dx, p.z + dz) && Math.hypot(car.x - p.x, car.z - p.z) < TRAFFIC;
  }

  /** 等不到就不等了：往別的方向走一小段，再重新決定 */
  private detour(): void {
    const p = this.root.position;
    this.waited = 0;
    const from = this.lookAt ?? this.yaw;
    for (let i = 0; i < 8; i++) {
      const a = from + Math.PI + (Math.random() - 0.5) * 2.4;
      const to: Spot = [p.x + Math.sin(a) * 5, p.z + Math.cos(a) * 5];
      const { grid } = this.world;
      if (!grid.isOpen(...to) || grid.isRoad(...to) || !grid.clear([p.x, p.z], to)) continue;
      if (this.head(to, 'idle', false)) return;
    }
    this.rest();
  }

  // ---- 骨頭 ----

  private reach(): void {
    const { at } = this.world.pile;
    const p = this.root.position;
    this.go('scoop', SCOOP);
    this.lookAt = Math.atan2(at.x - p.x, at.z - p.z);
    this.grabbed = false;
    this.replay('scoop');
  }

  private scoop(): void {
    if (!this.grabbed && this.left < SCOOP - GRAB) {
      this.grabbed = true;
      this.world.pile.take();
      this.carry(this.carrying + 1);
    }
    if (this.left > 0) return;
    if (this.world.pile.stage > 0) return this.reach();
    this.chore = 'deliver';
    this.rest();
  }

  // ---- 地道 ----

  /** 往洞口一跳，鑽進去 */
  private enter(hole: Hole): void {
    const { tower, shop } = this.world.tunnel;
    this.exit = hole === tower ? shop : tower;
    this.go('dive', DIVE);
    this.takeoff.copy(this.root.position);
    this.face(...hole.at);
    this.replay('startle');
  }

  private dive(): void {
    const { tower, shop } = this.world.tunnel;
    const [x, z] = (this.exit === shop ? tower : shop).at;
    const k = 1 - Math.max(0, this.left) / DIVE;
    const over = Math.min(1, k / JUMPING);
    this.leap(this.takeoff, this.ground(x, z), over);
    const down = MathUtils.clamp((k - JUMPING * 0.6) / (1 - JUMPING * 0.6), 0, 1);
    this.root.position.y -= DEPTH * down * down;
    this.squeeze(down * 3);
    if (this.left > 0) return;
    this.root.visible = false;
    this.go('under', UNDER);
  }

  /** 在地底走；洞口有人擋著就等一下再出來 */
  private crawl(): void {
    if (this.left > 0) return;
    const [x, z] = this.exit.at;
    if (this.world.others().some((o) => Math.hypot(o.x - x, o.z - z) < PERSONAL)) return;
    this.takeoff.copy(this.ground(x, z));
    this.root.position.copy(this.takeoff);
    this.go('climb', CLIMB);
    this.face(...this.exit.beside);
    this.yaw = this.lookAt!;
    this.play('idle');
    this.climb();
    this.root.visible = true;
  }

  /** 先探頭左右看看，再跳出來 */
  private climb(): void {
    const t = CLIMB - Math.max(0, this.left);
    const out = CLIMB - DIVE * JUMPING * 1.4;
    if (t < out) {
      const up = MathUtils.smoothstep(t, 0, 0.4) * PEEK;
      this.root.position.y = this.takeoff.y - DEPTH + up;
      this.squeeze(1);
      this.yaw += Math.cos(t * 6) * 0.03;
      return;
    }
    const k = Math.min(1, (t - out) / (CLIMB - out));
    this.play('startle', false, 0.1);
    this.leap(this.takeoff, this.ground(...this.exit.beside), k);
    this.root.position.y -= (DEPTH - PEEK) * (1 - k) ** 3;
    this.squeeze(1 - k * 2);
    if (this.left > 0) return;
    if (this.exit === this.world.tunnel.shop) return this.hand();
    this.chore = null;
    this.rest();
  }

  /** 從背上抓一把，丟給攤子裡的摳摳 */
  private hand(): void {
    const { counter } = this.world.tunnel;
    this.go('give', GIVE);
    this.face(counter.x, counter.z);
    this.grabbed = false;
    this.replay('give');
  }

  private give(): void {
    if (!this.grabbed && this.left < GIVE - THROW) {
      this.grabbed = true;
      this.carry(this.carrying - 1);
      this.airtime = 0;
    }
    if (this.left > 0) return;
    if (this.carrying > 0) return this.hand();
    this.chore = 'return';
    this.rest();
  }

  /** 丟出去的那一把：從肩膀飛到摳摳手上 */
  private flyBone(dt: number): void {
    this.tossed.visible = this.airtime < FLIGHT;
    if (!this.tossed.visible) return;
    const k = this.airtime / FLIGHT;
    const { position } = this.tossed;
    this.root.worldToLocal(position.copy(this.world.tunnel.counter)).multiplyScalar(k);
    position.y += HEIGHT * 0.8 * (1 - k) + ARC * 4 * k * (1 - k);
    this.tossed.rotation.x = k * 7;
    this.airtime += dt;
    if (this.airtime >= FLIGHT) this.world.onDeliver?.();
  }

  /** 從 from 跳到 to，跳到 k（0～1） */
  private leap(from: Vector3, to: Vector3, k: number): void {
    this.root.position.lerpVectors(from, to, k);
    this.root.position.y += LEAP * 4 * k * (1 - k);
  }

  /** 縮起身體才鑽得進洞：0 是平常的樣子，1 是最瘦 */
  private squeeze(k: number): void {
    const s = MathUtils.lerp(1, SLIM, MathUtils.clamp(k, 0, 1));
    this.root.scale.set(s, 1, s);
  }

  private face(x: number, z: number): void {
    const p = this.root.position;
    this.lookAt = Math.atan2(x - p.x, z - p.z);
  }

  private ground(x: number, z: number): Vector3 {
    return new Vector3(x, this.world.grid.heightAt(x, z), z);
  }

  /** 背上的骨頭掛在模型的 Carry，沒有就掛背後 */
  private hangBundle(): void {
    const hook = this.model.getObjectByName('Carry');
    this.model.updateMatrixWorld(true);
    if (hook) {
      hook.add(this.bundle);
      this.bundle.scale.setScalar(1 / hook.getWorldScale(new Vector3()).y);
    } else {
      this.root.add(this.bundle);
      this.bundle.position.set(0, HEIGHT * 0.55, -HEIGHT * 0.22);
    }
    this.carry(0);
  }

  private carry(n: number): void {
    this.carrying = n;
    // 骨頭的模型跟著龍一起載，要用到才拿
    if (n && !this.bundle.children.length) {
      this.bundle.add(...this.world.pile.bundle());
      this.tossed.add(...this.world.pile.bundle().slice(0, 1));
    }
    this.bundle.children.forEach((b, i) => (b.visible = i < n));
  }

  // ---- 被點到、睡覺 ----

  private jump(): void {
    const k = MathUtils.clamp((1 - this.left / STARTLE) / 0.45, 0, 1);
    this.model.position.y = 4 * k * (1 - k) * HOP;
    if (this.left > 0) return;
    this.model.position.y = 0;
    const was = this.before;
    this.before = null;
    if (was?.state === 'scoop') return this.reach();
    if (was?.state === 'walk' && this.then !== 'idle') {
      // 有事要辦：走到一半的路接著走
      this.go('walk', Infinity);
      return this.stride();
    }
    if (this.chore) return this.rest();
    this.flee();
  }

  /** 往背對你的方向小跑一段 */
  private flee(): void {
    this.lookAt ??= this.yaw;
    const viewer = this.lookAt;
    const p = this.root.position;
    const { grid } = this.world;
    for (let i = 0; i < 10; i++) {
      const a = viewer + Math.PI + (Math.random() - 0.5) * (1 + i * 0.3);
      const to = grid.nearest(p.x + Math.sin(a) * 8, p.z + Math.cos(a) * 8, 2);
      if (to && !grid.isRoad(...to) && this.head(to, 'idle', true)) return;
    }
    this.rest();
  }

  private doze(dt: number): void {
    this.rolling = Math.max(0, this.rolling - dt);
    this.model.rotation.z = Math.sin((1 - this.rolling / ROLL) * Math.PI * 2) * 0.22;
    if (!this.rolling) this.model.rotation.z = 0;
    if (this.night) return;
    this.model.rotation.z = this.rolling = 0;
    this.rest();
  }

  // ---- 其他 ----

  /** 不演，直接就定位：晚上躺在床上，白天站在床邊 */
  private settle(): void {
    this.carry(0);
    this.chore = null;
    this.rolling = 0;
    this.airtime = Infinity;
    this.root.visible = true;
    this.squeeze(0);
    this.before = null;
    this.model.position.y = this.model.rotation.z = 0;
    this.stand(...this.bed);
    this.yaw = this.root.rotation.y = 0.6;
    if (this.night) this.lie();
    else this.rest();
    this.clips.update(1);
  }

  private stand(x: number, z: number): void {
    this.root.position.set(x, this.world.grid.heightAt(x, z), z);
  }

  private play(name: string, loop = true, fade = 0.25, speed = 1): void {
    this.clips.play(this.clipOf(name), loop, fade);
    this.clips.speed = speed;
  }

  /** 同一段從頭再播一次 */
  private replay(name: string): void {
    this.clips.restart(this.clipOf(name));
    this.clips.speed = 1;
  }

  private clipOf(name: string): string {
    while (!this.clips.has(name) && STAND_IN[name]) name = STAND_IN[name];
    return name;
  }
}
