import {
  type AnimationAction,
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  type MeshLambertMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  PointLight,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadMob } from '../../../shared/three/mob-loader';
import type { Disguise } from '../../../core/site/koko-branch';
import { KokoDisguise } from './koko-disguise';
import { SHOP_SIZE, type ShopSpot } from './koko-spot';
import { KOKO_OUTFITS } from './koko-outfits';
import { secretCard } from './secret-card';
import type { SampleState } from '../../../core/site/charms';
import { charmMaterial, type CharmModel, CHARMS, loadCharm } from './charm-models';

/**
 * 碼頭的吊飾小舖和老闆摳摳（模型見 tools/blender/build_koko_shop.py、build_koko.py）。
 *
 * 有人騎過來，摳摳就從櫃檯底下跳出來打招呼，之後待著、偶爾講兩句；屋簷下掛著六種吊飾的樣品，風吹會晃。
 * 真的換吊飾在小舖的面板裡（shop/charm-shop.ts），這裡只管島上看得到的樣子。
 * 離島的分店是同一個攤子、同一隻，只是多了變裝（koko-disguise.ts）。
 */

/** 多近跳出來打招呼、多遠算離開了（下次再來會再跳一次） */
const HELLO = 13;
const BYE = 24;
/** 多遠就不畫摳摳（躲在櫃檯後面，本來也看不清楚） */
const FAR = 55;
/** 隔幾秒動一下：講兩句，每幾次有一次改成轉身整理架子 */
const CHATTY = 9;
const TIDY_EVERY = 3;
/** 哥布林送骨頭來、或客人在看旁邊的洞：轉過去看幾秒、轉多少（洞在攤子左邊） */
const GLANCE = 2.2;
const GLANCE_TURN = -0.85;
/** 吊飾樣品跟架子上的比是多大 */
const SAMPLE = 0.56;
const LAMP = 5;
/** 掏吊飾（give 動作）：第幾秒放音效（最亮的一下在它開始後半秒）、掏出來、收掉；拿在手上多大 */
const SOUND = 0.95;
const PULL = 1.5;
const GIVE_END = 3.6;
const IN_HAND = 0.44;
/** 湊過去看牠掏：鏡頭放哪、看哪裡（小舖的座標） */
const VIEW_FROM = new Vector3(0.1, 1.45, 2.55);
const VIEW_AT = new Vector3(-0.14, 1.2, 0);
/** 站在櫃檯前面看：看哪裡、左右和上下至少要看到多寬（半寬、半高）；直的畫面窄，剛好放得下六種吊飾 */
const FRONT = { y: 1.42, z: 0.6, halfW: 1.5, halfH: 1.2 };
const FRONT_TALL = { y: 1.42, z: 0.6, halfW: 1.3, halfH: 1.2 };
/** 看旁邊的洞：鏡頭在左前方，洞、骨頭袋和摳摳都要在畫面裡（小舖的座標；半寬、半高） */
const HOLE_FROM = new Vector3(-0.3, 0.3, 1).normalize();
const HOLE_AT = new Vector3(-1.35, 0.75, 0);
const HOLE_HALF = { w: 1.95, h: 1.75 };
/** 摳摳的頭頂、身體中間（對話泡泡、點牠的地方）；吊飾從掛鉤往下多少是中間 */
const HEAD = new Vector3(0, 1.92, 0);
const BODY = new Vector3(0, 1.15, 0);
const HANG = 0.2;
/** 站在櫃檯前面時，東西在畫面上的哪裡（px） */
export interface StallSpots {
  charms: Readonly<Record<string, readonly [x: number, y: number]>>;
  /** 相鄰吊飾隔多遠：點的範圍照這個大小 */
  gap: number;
  head: readonly [x: number, y: number];
  body: readonly [x: number, y: number];
  /** 旁邊的地道口；分店沒有，是 null */
  hole: readonly [x: number, y: number] | null;
}

type Clip = 'idle' | 'talk' | 'tidy' | 'entrance' | 'give';

export class KokoStall {
  readonly root = new Group();
  /** 會擋住鏡頭、拍照時當主角的部分 */
  readonly parts: Object3D[];
  private readonly mixer: AnimationMixer;
  private readonly actions: ReadonlyMap<string, AnimationAction>;
  /** 屋簷下的六種：還沒拍到的只掛 card，看不到 charm */
  private readonly samples: { id: string; root: Group; charm: Object3D; card: Object3D }[] = [];
  private states: Readonly<Record<string, SampleState>> = {};
  /** 旁邊的地道口（世界座標） */
  private hole: Vector3 | null = null;
  /** 客人在看那個洞 */
  private peeking = false;
  /** 有客人站在櫃檯前面 */
  private guest = false;
  private away = false;
  private glance = 0;
  private readonly disguise: KokoDisguise | null;
  private readonly shades: MeshStandardMaterial[] = [];
  private current: AnimationAction | null = null;
  private greeted = false;
  private quiet = 0;
  private chats = 0;
  /** 右手（掛吊飾的地方）、六種吊飾各一個，掏到誰才顯示誰 */
  private readonly hand: Object3D | undefined;
  private readonly held = new Map<string, Object3D>();
  private giving: { charm: Object3D; onSound: (() => void) | null; done: () => void } | null = null;

  private constructor(
    shop: Object3D,
    private readonly koko: Object3D,
    charms: readonly (CharmModel | null)[],
    private readonly lamp: PointLight,
    spot: ShopSpot,
    look: Disguise | null,
  ) {
    this.root.name = 'thing_koko_shop';
    this.root.position.copy(spot.at);
    this.root.rotation.y = spot.facing;
    this.root.scale.setScalar(SHOP_SIZE);
    shop.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      const m = o.material as MeshStandardMaterial;
      if (m.name !== 'lamp_glow') return;
      m.emissive.set('#ffe2a0');
      this.shades.push(m);
    });
    const seat = shop.getObjectByName('KokoSpot');
    if (seat) {
      koko.position.copy(seat.position);
      koko.scale.copy(seat.scale);
    }
    const lampAt = shop.getObjectByName('LampSpot');
    this.root.updateWorldMatrix(false, false);
    if (lampAt) this.root.localToWorld(this.lamp.position.copy(lampAt.position));
    this.root.add(shop, koko);
    this.hand = koko.getObjectByName('Charm');
    this.hangSamples(shop, charms);
    dress(koko);
    this.disguise = look && KokoDisguise.wear(koko, look);
    this.parts = [shop, koko];
    this.mixer = new AnimationMixer(koko);
    this.actions = new Map(koko.animations.map((c) => [c.name, this.mixer.clipAction(c)]));
    this.mixer.addEventListener('finished', () => this.play('idle'));
    this.play('idle');
  }

  /** 燈籠的光：開始畫之前就要放進場景。小舖晚一點才到，那時候才多一盞燈，全部材質都要重編 */
  static lantern(): PointLight {
    const light = new PointLight('#ffd08a', 0, 7, 1.6);
    return light;
  }

  static async load(lamp: PointLight, spot: ShopSpot, look: Disguise | null): Promise<KokoStall> {
    const [shop, koko, ...charms] = await Promise.all([
      new GLTFLoader().loadAsync('/models/koko_shop.glb').then((g) => g.scene),
      loadMob('koko'),
      ...CHARMS.map((spec) => loadCharm(spec).catch(() => null)),
    ]);
    return new KokoStall(shop, koko, charms, lamp, spot, look);
  }

  /** 燈籠開幾成（白天 0、晚上 1） */
  setLit(lit: number): void {
    this.lamp.intensity = LAMP * lit;
    for (const m of this.shades) m.emissiveIntensity = 2.2 * lit;
  }

  update(t: number, dt: number, bike: Vector3): void {
    const d = bike.distanceTo(this.root.position);
    this.koko.visible = d < FAR;
    if (!this.koko.visible) return;
    this.samples.forEach(({ id, root }, i) => {
      const ready = this.guest && this.states[id] === 'ready';
      root.rotation.z = Math.sin(t * (ready ? 3.4 : 1.4) + i * 1.7) * (ready ? 0.16 : 0.07);
    });
    this.glance = Math.max(0, this.glance - dt);
    const facing = this.away ? Math.PI : this.glance || this.peeking ? GLANCE_TURN : 0;
    const turn = facing - this.koko.rotation.y;
    this.koko.rotation.y += turn * (1 - Math.exp(-dt * 7));
    if (this.guest) this.greeted = true;
    else if (!this.greeted && d < HELLO) {
      this.greeted = true;
      this.quiet = 0;
      this.play('entrance');
    } else if (d > BYE) this.greeted = false;
    else if (this.greeted && (this.quiet += dt) > CHATTY) {
      this.quiet = 0;
      this.play(++this.chats % TIDY_EVERY ? 'talk' : 'tidy');
    }
    this.mixer.update(dt);
    this.disguise?.update(dt);
    this.handOver();
  }

  /** 從錢袋掏出 id 那種吊飾：該出聲的時候叫 onSound，演完（或被打斷）才結束。沒有那種就不演 */
  give(id: string, onSound: () => void): Promise<void> {
    this.stopGiving();
    const charm = this.held.get(id);
    if (!charm || !this.actions.has('give')) return Promise.resolve();
    this.greeted = true;
    this.quiet = 0;
    this.play('give');
    return new Promise((done) => (this.giving = { charm, onSound, done }));
  }

  stopGiving(): void {
    if (!this.giving) return;
    const { charm, done } = this.giving;
    this.giving = null;
    charm.visible = false;
    this.play('idle');
    done();
  }

  /** 有客人站到櫃檯前面、客人走了 */
  serve(guest: boolean): void {
    this.guest = guest;
    if (guest) return;
    this.away = false;
    this.peek(false);
  }

  /** 旁邊挖了一個洞 */
  dig(hole: Vector3): void {
    this.hole = hole;
  }

  /** 客人過去看旁邊的洞、回到櫃檯；沒有洞可以看就回傳 false */
  peek(on: boolean): boolean {
    this.peeking = on && !!this.hole;
    for (const { root } of this.samples) root.visible = !this.peeking; // 從旁邊看會擋住摳摳的臉
    return this.peeking;
  }

  /** 每種吊飾的狀態；不知道的當作還沒拍到 */
  show(states: Readonly<Record<string, SampleState>>): void {
    this.states = states;
    for (const { id, charm, card } of this.samples) {
      charm.visible = (states[id] ?? 'locked') !== 'locked';
      card.visible = !charm.visible;
    }
  }

  /** 講一句話；away 是轉過去背對著客人 */
  say(away: boolean): void {
    this.away = away;
    if (!this.giving && !away) this.play('talk');
  }

  /** 哥布林丟了一包骨頭過來：轉過去看一眼。正在跟客人講話就只轉頭 */
  receive(): void {
    if (this.giving || this.away) return;
    if (!this.guest) this.play('talk');
    this.glance = GLANCE;
    this.quiet = 0;
  }

  /** 分店店長的變裝掉下來 */
  slip(): void {
    this.disguise?.slip();
  }

  /** 站在櫃檯前面（或洞口前面）的鏡頭：照畫面的長寬比退到剛好看得到全部 */
  front(pos: Vector3, look: Vector3, aspect: number, fov: number): void {
    const tan = Math.tan((fov * Math.PI) / 360);
    if (this.peeking) {
      const back = Math.max(HOLE_HALF.h / tan, HOLE_HALF.w / (tan * aspect));
      this.root.localToWorld(look.copy(HOLE_AT));
      this.root.localToWorld(pos.copy(HOLE_AT).addScaledVector(HOLE_FROM, back));
      return;
    }
    const v = aspect < 1.2 ? FRONT_TALL : FRONT;
    const back = Math.max(v.halfH / tan, v.halfW / (tan * aspect));
    this.root.localToWorld(look.set(0, v.y, v.z));
    this.root.localToWorld(pos.set(0, v.y + 0.12, v.z + back));
  }

  spots(camera: PerspectiveCamera, w: number, h: number): StallSpots {
    const onScreen = (p: Vector3): [number, number] => {
      p.project(camera);
      return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h];
    };
    const at = (p: Vector3) => onScreen(this.root.localToWorld(p));
    const charms = Object.fromEntries(
      this.samples.map(({ id, root }) => {
        const p = root.position.clone();
        p.y -= HANG;
        return [id, at(p)];
      }),
    );
    const xs = Object.values(charms)
      .map(([x]) => x)
      .sort((a, b) => a - b);
    const gap = Math.min(...xs.slice(1).map((x, i) => x - xs[i]!), 120);
    const hole = this.hole && onScreen(this.hole.clone());
    return { charms, gap, head: at(HEAD.clone()), body: at(BODY.clone()), hole };
  }

  /** 看牠掏東西的鏡頭 */
  view(pos: Vector3, look: Vector3): void {
    this.root.localToWorld(pos.copy(VIEW_FROM));
    this.root.localToWorld(look.copy(VIEW_AT));
  }

  private handOver(): void {
    if (!this.giving || !this.hand) return;
    const time = this.actions.get('give')!.time;
    const { charm, onSound } = this.giving;
    if (time >= GIVE_END || this.current !== this.actions.get('give')) return this.stopGiving();
    if (onSound && time >= SOUND) {
      this.giving.onSound = null;
      onSound();
    }
    if (time < PULL) return;
    charm.visible = true;
    this.root.worldToLocal(this.hand.getWorldPosition(charm.position));
    charm.rotation.z = Math.sin(time * 7) * 0.12;
    // 掏出來那一下彈大一點
    charm.scale.setScalar(IN_HAND * (1 + 0.5 * Math.exp(-(time - PULL) * 6)));
  }

  private play(name: Clip): void {
    const next = this.actions.get(name);
    if (!next) return;
    const last = this.current;
    next.reset().setLoop(name === 'idle' ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = true;
    if (last && last !== next) {
      // 跳出來要乾脆，其他的慢慢接過去
      if (name === 'entrance') last.stop();
      else {
        last.fadeOut(0.15);
        next.fadeIn(0.15);
      }
    }
    next.play();
    this.current = next;
  }

  private hangSamples(shop: Object3D, charms: readonly (CharmModel | null)[]): void {
    const material = charmMaterial();
    const secret = secretCard();
    charms.forEach((charm, i) => {
      const hook = shop.getObjectByName(`Hook${i}`);
      if (!charm) return;
      const sample = new Group();
      sample.add(new Mesh(charm.solid, material));
      if (charm.skin) sample.add(new Mesh(charm.skin.geometry, charm.skin.material));
      const held = sample.clone();
      held.visible = false;
      this.root.add(held);
      this.held.set(charm.spec.id, held);
      if (!hook) return;
      const card = secret.clone();
      const root = new Group().add(sample, card);
      root.position.copy(hook.position);
      root.scale.setScalar(SAMPLE);
      shop.add(root);
      this.samples.push({ id: charm.spec.id, root, charm: sample, card });
    });
    this.show(this.states);
  }
}

/** 照訪客那邊的星期幾換衣服，一天一個顏色 */
export function dress(koko: Object3D): void {
  const { main, trim } = KOKO_OUTFITS[new Date().getDay()]!;
  koko.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshLambertMaterial;
    if (m.name === 'Outfit') m.color.set(main);
    else if (m.name === 'OutfitTrim') m.color.set(trim);
  });
}
