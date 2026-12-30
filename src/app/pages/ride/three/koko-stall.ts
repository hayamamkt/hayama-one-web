import {
  type AnimationAction,
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PointLight,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadMob } from '../../../shared/three/mob-loader';
import { charmMaterial, type CharmModel, CHARMS, loadCharm } from './charm-models';

/**
 * 碼頭的吊飾小舖和老闆摳摳（模型見 tools/blender/build_koko_shop.py、build_koko.py）。
 *
 * 有人騎過來，摳摳就從櫃檯底下跳出來打招呼，之後待著、偶爾講兩句；屋簷下掛著六種吊飾的樣品，風吹會晃。
 * 真的換吊飾在小舖的面板裡（shop/charm-shop.ts），這裡只管島上看得到的樣子。
 */

/** 下碼頭的右手邊、吊飾架再過去一點；正面（+z）轉向騎過來的人 */
const AT = new Vector3(-33.4, 0.62, 38.6);
const FACING = -0.75;
const SIZE = 1.25;

/** 多近跳出來打招呼、多遠算離開了（下次再來會再跳一次） */
const HELLO = 13;
const BYE = 24;
/** 多遠就不畫摳摳（躲在櫃檯後面，本來也看不清楚） */
const FAR = 55;
/** 隔幾秒講兩句 */
const CHATTY = 9;
/** 吊飾樣品跟架子上的比是多大 */
const SAMPLE = 0.56;
const LAMP = 5;

type Clip = 'idle' | 'talk' | 'entrance' | 'give';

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
    this.hangSamples(shop, charms);
    this.root.add(shop, koko, this.lamp);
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
      this.play('talk');
    }
    this.mixer.update(dt);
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
      if (!charm || !hook) return;
      const sample = new Group();
      sample.position.copy(hook.position);
      sample.scale.setScalar(SAMPLE);
      sample.add(new Mesh(charm.solid, material));
      if (charm.skin) sample.add(new Mesh(charm.skin.geometry, charm.skin.material));
      shop.add(sample);
      this.samples.push(sample);
    });
  }
}
