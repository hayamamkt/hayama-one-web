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
  PointLight,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadMob } from '../../../shared/three/mob-loader';
import { KOKO_OUTFITS } from './koko-outfits';
import { charmMaterial, type CharmModel, CHARMS, loadCharm } from './charm-models';

/**
 * 碼頭的吊飾小舖和老闆摳摳（模型見 tools/blender/build_koko_shop.py、build_koko.py）。
 *
 * 有人騎過來，摳摳就從櫃檯底下跳出來打招呼，之後待著、偶爾講兩句；屋簷下掛著六種吊飾的樣品，風吹會晃。
 * 真的換吊飾在小舖的面板裡（shop/charm-shop.ts），這裡只管島上看得到的樣子。
 */

/** 下碼頭的左手邊，跟右邊的吊飾架隔著路相對；正面（+z）轉向騎過來的人 */
const AT = new Vector3(-40.9, 0.98, 42.4);
const FACING = 0.5;
const SIZE = 1.2;
/** 地板的半寬、半深（公尺），底下不長草 */
const HALF_W = 1.7;
const HALF_D = 1.2;

/** 多近跳出來打招呼、多遠算離開了（下次再來會再跳一次） */
const HELLO = 13;
const BYE = 24;
/** 多遠就不畫摳摳（躲在櫃檯後面，本來也看不清楚） */
const FAR = 55;
/** 隔幾秒動一下：講兩句，每幾次有一次改成轉身整理架子 */
const CHATTY = 9;
const TIDY_EVERY = 3;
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

type Clip = 'idle' | 'talk' | 'tidy' | 'entrance' | 'give';

export class KokoStall {
  readonly root = new Group();
  /** 會擋住鏡頭、拍照時當主角的部分 */
  readonly parts: Object3D[];
  private readonly mixer: AnimationMixer;
  private readonly actions: ReadonlyMap<string, AnimationAction>;
  private readonly samples: Object3D[] = [];
  private readonly lamp = new PointLight('#ffd08a', 0, 7, 1.6);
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
  ) {
    this.root.name = 'thing_koko_shop';
    this.root.position.copy(AT);
    this.root.rotation.y = FACING;
    this.root.scale.setScalar(SIZE);
    shop.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      const m = o.material as MeshStandardMaterial;
      if (m.name !== 'lamp_glow') return;
      m.emissive.set('#ffe2a0');
      this.shades.push(m);
    });
    const spot = shop.getObjectByName('KokoSpot');
    if (spot) {
      koko.position.copy(spot.position);
      koko.scale.copy(spot.scale);
    }
    const lampAt = shop.getObjectByName('LampSpot');
    if (lampAt) this.lamp.position.copy(lampAt.position);
    this.root.add(shop, koko, this.lamp);
    this.hand = koko.getObjectByName('Charm');
    this.hangSamples(shop, charms);
    dress(koko);
    this.parts = [shop, koko];
    this.mixer = new AnimationMixer(koko);
    this.actions = new Map(koko.animations.map((c) => [c.name, this.mixer.clipAction(c)]));
    this.mixer.addEventListener('finished', () => this.play('idle'));
    this.play('idle');
  }

  static async load(): Promise<KokoStall> {
    const [shop, koko, ...charms] = await Promise.all([
      new GLTFLoader().loadAsync('/models/koko_shop.glb').then((g) => g.scene),
      loadMob('koko'),
      ...CHARMS.map((spec) => loadCharm(spec).catch(() => null)),
    ]);
    return new KokoStall(shop, koko, charms);
  }

  /** 這裡是小舖的地板嗎（鋪草皮時跳過） */
  static clears(x: number, z: number): boolean {
    const [dx, dz] = [x - AT.x, z - AT.z];
    const [c, s] = [Math.cos(FACING), Math.sin(FACING)];
    return Math.abs(dx * c - dz * s) < HALF_W && Math.abs(dx * s + dz * c) < HALF_D;
  }

  setNight(night: boolean): void {
    this.lamp.intensity = night ? LAMP : 0;
    for (const m of this.shades) m.emissiveIntensity = night ? 2.2 : 0;
  }

  update(t: number, dt: number, bike: Vector3): void {
    const d = bike.distanceTo(this.root.position);
    this.koko.visible = d < FAR;
    if (!this.koko.visible) return;
    this.samples.forEach((s, i) => (s.rotation.z = Math.sin(t * 1.4 + i * 1.7) * 0.07));
    if (!this.greeted && d < HELLO) {
      this.greeted = true;
      this.quiet = 0;
      this.play('entrance');
    } else if (d > BYE) this.greeted = false;
    else if (this.greeted && (this.quiet += dt) > CHATTY) {
      this.quiet = 0;
      this.play(++this.chats % TIDY_EVERY ? 'talk' : 'tidy');
    }
    this.mixer.update(dt);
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
      sample.position.copy(hook.position);
      sample.scale.setScalar(SAMPLE);
      shop.add(sample);
      this.samples.push(sample);
    });
  }
}

/** 照訪客那邊的星期幾換衣服，一天一個顏色 */
function dress(koko: Object3D): void {
  const { main, trim } = KOKO_OUTFITS[new Date().getDay()]!;
  koko.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshLambertMaterial;
    if (m.name === 'Outfit') m.color.set(main);
    else if (m.name === 'OutfitTrim') m.color.set(trim);
  });
}
