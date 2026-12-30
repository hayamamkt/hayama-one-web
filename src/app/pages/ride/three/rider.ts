import {
  type AnimationAction,
  AnimationMixer,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  Color,
  LoopOnce,
  LoopRepeat,
  Mesh,
  type MeshBasicMaterial,
  type Object3D,
  Quaternion,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ITEMS, type Part, RIDE, RULES, type RiderModel } from '../../../core/site/rider-kit';
import { type Outfit } from '../../../core/site/outfit';

/** 換裝時決定穿哪一件的部位（其他部位是顏色） */
const WEARABLE = ['hair', 'top', 'bottom', 'socks', 'shoes', 'hat', 'glasses', 'wear'] as const;
/** 模型裡一件衣服的名稱開頭 */
const PIECE = /^(Hair|Top|Bottom|Socks|Shoes|Hat|Face|Wear)_/;
/** 騎車的四段動畫：時間就是曲柄轉到哪（1 秒＝一圈） */
const RIDE_CLIPS = ['Ride', 'RideLeft', 'RideRight', 'RideStop'] as const;
/** 下車走路的兩段：站著、走（Walk 一輪是左右腳各一步） */
const FOOT_CLIPS = ['Idle', 'Walk'] as const;
/** 坐長椅的三段（西羅做的，handoff/sit）：坐下、坐著、起身 */
const SIT_CLIPS = ['SitDown', 'SitIdle', 'StandUp'] as const;
export type SitClip = (typeof SIT_CLIPS)[number];

/**
 * 坐長椅的數字（公尺，人沒縮放時）：
 * - edge：臀部離椅子前緣多遠（不要坐正中間，不然小腿插進椅子）
 * - slide：站的地方離坐的地方多遠（動作是原地的，坐下時程式要把人往後移，腳才不滑）
 * - down、up：動作播到幾成（0～1）的時候在滑
 * - hip：坐好後臀部離腳底多高
 */
export const SIT: Record<
  RiderModel,
  { edge: number; slide: number; down: [number, number]; up: [number, number] }
> = {
  kid: { edge: 0.17, slide: 0.292, down: [0.38, 0.78], up: [0.12, 0.52] },
  woman: { edge: 0.16, slide: 0.402, down: [0.1, 0.85], up: [0.15, 0.9] },
  man: { edge: 0.16, slide: 0.412, down: [0.1, 0.85], up: [0.15, 0.9] },
};
export const SIT_HIP = 0.5;
/** 走一輪前進多遠：身高（eye）的幾倍（量兩隻腳前後擺多開） */
const STRIDE = 0.75;
/** 揮手：右手的上臂、前臂往哪邊伸（騎士自己的座標，-x 是右手邊），前臂左右擺多大、一秒擺幾下 */
const WAVE = {
  upper: new Vector3(-0.75, 0.65, 0.1).normalize(),
  sway: 0.55,
  beat: 2.2,
};
/** 晚上：材質不吃光，自己把顏色乘暗一點、偏藍一點，才跟月光下的島搭得起來 */
const NIGHT = new Color(0.4, 0.45, 0.66);
const WHITE = new Color(1, 1, 1);

/** 一件可以染色的小東西：頂點顏色的原本樣子、主色（出現最多次的那個顏色） */
interface Dye {
  readonly attr: BufferAttribute | InterleavedBufferAttribute;
  readonly orig: Float32Array;
  readonly main: Color;
}

/**
 * 騎腳踏車的人（模型、衣服、四張臉是「六夏箱庭」交接的，見 tools/ride-kit/README.md）。
 * 模型裡所有衣服都穿在身上，換裝就是把沒穿的藏起來；顏色改材質 outfit_*。
 * 身上的小東西（背包、圍巾…）的顏色畫在頂點上，換色改頂點顏色（dye）。
 * 材質不吃光（unlit、平塗），晚上自己調暗（setNight）。
 * 人和車的原點一樣（兩輪中間的地面、朝 +z），直接放進車子裡就坐好了。
 */
export class Rider {
  readonly root: Object3D;
  /** 頭頂大概多高（公尺，坐在車上）：拍照時的眼睛、換裝時鏡頭看哪裡 */
  readonly eye: number;
  private readonly pieces = new Map<string, Object3D>();
  /**
   * skin、hair、top… → 材質。同一個名字可能有好幾份：three 載模型時，
   * 有些部分（例如沒有法線的鞋帶）會另外複製一份材質，名字一樣，要一起上色
   */
  private readonly paints = new Map<string, Set<MeshBasicMaterial>>();
  /** 每個材質白天的顏色（晚上拿來乘暗；換裝改色時跟著更新） */
  private readonly base = new Map<MeshBasicMaterial, Color>();
  private readonly morphs: Mesh[] = [];
  private readonly mixer: AnimationMixer;
  private readonly act: Record<
    (typeof RIDE_CLIPS)[number] | (typeof FOOT_CLIPS)[number] | SitClip,
    AnimationAction
  >;
  private face: MeshBasicMaterial | null = null;
  /**
   * 臉的貼圖本來的位移和縮放：gltfpack 把 UV 壓成整數，靠這組數字還原（KHR_texture_transform）。
   * 換臉的時候要抄到新貼圖上，眨眼也是在這組位移上再往下挪半張
   */
  private faceUv: { offset: Vector2; repeat: Vector2; rotation: number; center: Vector2 } | null =
    null;
  private faceUrl = '';
  /** 身上的小東西 → 它的頂點顏色（換色用） */
  private readonly dyes = new Map<string, Dye[]>();
  private night = false;
  /** 走路的程度：0 是站著、1 是在走 */
  private pace = 0;
  /** 揮手之前手臂的姿勢 */
  private armRest: [Object3D, Quaternion][] = [];
  /** 下一次眨眼還有幾秒；正在閉眼的話是負的 */
  private blink = 2;

  constructor(
    gltf: GLTF,
    readonly model: RiderModel = 'kid',
  ) {
    this.root = gltf.scene;
    this.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.frustumCulled = false; // 骨頭動了，包圍盒沒跟著變，會被誤切掉
      o.castShadow = true;
      const m = o.material as MeshBasicMaterial;
      m.toneMapped = false; // 平塗，顏色跟原圖一樣
      this.base.set(m, m.color.clone());
      const zone = /^outfit_(\w+)$/.exec(m.name);
      if (zone) this.paints.set(zone[1], (this.paints.get(zone[1]) ?? new Set()).add(m));
      if (m.name === 'face') {
        this.face = m;
        const t = m.map;
        if (t)
          this.faceUv = {
            offset: t.offset.clone(),
            repeat: t.repeat.clone(),
            rotation: t.rotation,
            center: t.center.clone(),
          };
        // 臉貼在頭上，跟頭一樣深：往前挪一點才不會閃
        m.depthWrite = false;
        m.polygonOffset = true;
        m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
      }
      if (o.morphTargetDictionary) this.morphs.push(o);
    });
    this.root.traverse((o) => {
      if (PIECE.test(o.name) && !this.pieces.has(o.name) && !this.pieces.has(o.parent?.name ?? ''))
        this.pieces.set(o.name, o);
    });
    for (const [name, piece] of this.pieces)
      if (name.startsWith('Wear_')) this.readDye(name, piece);
    this.mixer = new AnimationMixer(this.root);
    const clip = (name: string) => {
      const c = gltf.animations.find((a) => a.name === name);
      if (!c) throw new Error(`騎士少了動畫 ${name}`);
      const action = this.mixer.clipAction(c);
      action.setLoop(LoopOnce, 1).clampWhenFinished = true;
      action.play().paused = true;
      action.setEffectiveWeight(0);
      return action;
    };
    this.act = {
      Ride: clip('Ride'),
      RideLeft: clip('RideLeft'),
      RideRight: clip('RideRight'),
      RideStop: clip('RideStop'),
      Idle: clip('Idle'),
      Walk: clip('Walk'),
      SitDown: clip('SitDown'),
      SitIdle: clip('SitIdle'),
      StandUp: clip('StandUp'),
    };
    this.act.SitIdle.setLoop(LoopRepeat, Infinity).clampWhenFinished = false;
    this.ride(0);
    const head = this.root.getObjectByName('Head');
    this.root.updateMatrixWorld(true);
    this.eye = head ? head.getWorldPosition(new Vector3()).y + 0.08 : 1.4;
  }

  /** 換裝：照 outfit.pick 顯示衣服、上色、調變形 */
  setOutfit(o: Outfit): void {
    const opt = (part: Part) => ITEMS[part][o.pick[part]] ?? ITEMS[part][0];
    const id = Object.fromEntries(WEARABLE.map((k) => [k, opt(k).value])) as Record<
      (typeof WEARABLE)[number],
      string
    >;
    if (includes(RULES.noBottom, id.top)) id.bottom = ''; // 洋裝：不穿下身
    const on = new Set(Object.values(id));
    for (const [name, obj] of this.pieces) obj.visible = on.has(name);
    this.paint('skin', opt('skin').value);
    this.paint('hair', opt('hair_color').value);
    for (const k of ['top', 'bottom', 'shoes'] as const)
      this.paint(k, opt(`${k}_color`).value || opt(k).color || 'ffffff');
    this.paint('socks', opt('socks').color ?? 'ffffff');
    const wear = opt('wear');
    if (wear.value) this.dye(wear.value, wear.fixed ? '' : opt('wear_color').value);
    this.morph('under_hat', includes(RULES.coversHair, id.hat));
    this.morph('snug', id.hair === 'Hair_Buzz');
    this.morph('in_shoes', includes(RULES.closedShoes, id.shoes));
    this.morph('under_pants', includes(RULES.longPants, id.bottom));
  }

  /** 換臉（faces/*.png：上半張張眼、下半張閉眼） */
  async setFace(url: string): Promise<void> {
    if (!this.face || url === this.faceUrl) return;
    this.faceUrl = url;
    const t: Texture = await new TextureLoader().loadAsync(url);
    if (url !== this.faceUrl) return t.dispose(); // 載入途中又換了別張
    t.flipY = false;
    t.colorSpace = SRGBColorSpace;
    if (this.faceUv) {
      t.offset.copy(this.faceUv.offset);
      t.repeat.copy(this.faceUv.repeat);
      t.rotation = this.faceUv.rotation;
      t.center.copy(this.faceUv.center);
    }
    this.face.map?.dispose();
    this.face.map = t;
    this.face.needsUpdate = true;
  }

  setNight(night: boolean): void {
    if (night === this.night) return;
    this.night = night;
    for (const [m, day] of this.base) m.color.copy(day).multiply(night ? NIGHT : WHITE);
  }

  /** 騎車的姿勢。crank：曲柄轉到幾弧度；steer：把手（正＝往左）；stand：停車撐地 0～1 */
  ride(crank: number, steer = 0, stand = 0): void {
    this.restArm();
    const t = (((crank / (Math.PI * 2)) % 1) + 1) % 1;
    const turn = Math.max(-1, Math.min(1, steer / RIDE.steer));
    const w = {
      Ride: 1 - Math.abs(turn),
      RideLeft: Math.max(turn, 0),
      RideRight: Math.max(-turn, 0),
    };
    for (const name of ['Ride', 'RideLeft', 'RideRight'] as const) {
      this.act[name].time = t;
      this.act[name].setEffectiveWeight(w[name] * (1 - stand));
    }
    this.act.RideStop.setEffectiveWeight(stand);
    for (const name of [...FOOT_CLIPS, ...SIT_CLIPS]) this.act[name].setEffectiveWeight(0);
    this.mixer.update(0);
  }

  /** 下車用走的：這一格走了 distance 公尺，0 就是站著 */
  stroll(dt: number, distance: number): void {
    const { Idle, Walk } = this.act;
    this.pace += ((distance > 0 ? 1 : 0) - this.pace) * (1 - Math.exp(-dt * 12));
    Idle.time = (Idle.time + dt) % Idle.getClip().duration;
    const cycle = Walk.getClip().duration;
    Walk.time = (Walk.time + (distance / (STRIDE * this.eye)) * cycle) % cycle;
    for (const name of [...RIDE_CLIPS, ...SIT_CLIPS]) this.act[name].setEffectiveWeight(0);
    Idle.setEffectiveWeight(1 - this.pace);
    Walk.setEffectiveWeight(this.pace);
    this.mixer.update(0);
  }

  /** 動作多長（秒） */
  sitLength(clip: SitClip): number {
    return this.act[clip].getClip().duration;
  }

  /** 坐長椅的姿勢：clip 播到 time 秒（SitIdle 會自己循環）。其他動作的權重歸零 */
  sit(clip: SitClip, time: number): void {
    for (const name of [...RIDE_CLIPS, ...FOOT_CLIPS]) this.act[name].setEffectiveWeight(0);
    for (const name of SIT_CLIPS) this.act[name].setEffectiveWeight(name === clip ? 1 : 0);
    const a = this.act[clip];
    const length = a.getClip().duration;
    a.time = clip === 'SitIdle' ? time % length : Math.min(time, length);
    this.mixer.update(0);
  }

  /** 坐下／起身的時候，原點要在「坐的地方」前面幾公尺（t 是動作播到幾成，0～1） */
  sitAhead(clip: 'SitDown' | 'StandUp', t: number): number {
    const { slide, down, up } = SIT[this.model];
    const [a, b] = clip === 'StandUp' ? up : down;
    const s = Math.min(Math.max((t - a) / (b - a), 0), 1);
    const k = s * s * (3 - 2 * s);
    return slide * (clip === 'StandUp' ? k : 1 - k);
  }

  /**
   * 舉起右手揮一揮：擺好騎車的姿勢（ride）之後叫。k 是舉多高（0～1），t 是秒數。
   * 動畫只在姿勢有變時才寫骨頭，所以記下原本的姿勢，下一次 ride 先還原，手才不會越轉越歪
   */
  wave(k: number, t: number): void {
    const arm = ['UpperArmR', 'LowerArmR'].flatMap((n) => this.root.getObjectByName(n) ?? []);
    if (arm.length < 2 || k <= 0) return;
    this.restArm();
    const sway = Math.sin(t * WAVE.beat * Math.PI * 2) * WAVE.sway;
    const to = [WAVE.upper, new Vector3(sway - 0.1, 1, 0.1).normalize()];
    const body = this.root.getWorldQuaternion(new Quaternion());
    this.armRest = arm.map((bone) => [bone, bone.quaternion.clone()]);
    arm.forEach((bone, i) => {
      bone.updateWorldMatrix(true, false);
      const now = bone.getWorldQuaternion(new Quaternion());
      // 骨頭自己的 +Y 朝手掌：轉到想要的方向，再換回父骨頭的座標
      const from = new Vector3(0, 1, 0).applyQuaternion(now);
      const want = to[i]!.clone().applyQuaternion(body);
      const world = new Quaternion().setFromUnitVectors(from, want).multiply(now);
      const parent = bone.parent!.getWorldQuaternion(new Quaternion()).invert();
      bone.quaternion.slerp(parent.multiply(world), k);
    });
  }

  private restArm(): void {
    for (const [bone, rest] of this.armRest) bone.quaternion.copy(rest);
    this.armRest = [];
  }

  /** 每一格叫一次：偶爾眨個眼 */
  update(dt: number): void {
    const map = this.face?.map;
    if (!map) return;
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 2 + Math.random() * 3;
    const base = this.faceUv?.offset.y ?? 0;
    map.offset.y = base + (this.blink < 0 ? 0.5 : 0);
  }

  private paint(zone: string, hex: string): void {
    for (const m of this.paints.get(zone) ?? []) {
      m.color.set(`#${hex}`);
      this.base.set(m, m.color.clone());
      if (this.night) m.color.multiply(NIGHT);
    }
  }

  /** 記下一件小東西本來的頂點顏色，找出主色 */
  private readDye(name: string, piece: Object3D): void {
    const list: Dye[] = [];
    const count = new Map<string, { n: number; c: Color }>();
    piece.traverse((o) => {
      const attr = o instanceof Mesh ? o.geometry.getAttribute('color') : undefined;
      if (!attr) return;
      const orig = new Float32Array(attr.count * 3);
      for (let i = 0; i < attr.count; i++) {
        orig.set([attr.getX(i), attr.getY(i), attr.getZ(i)], i * 3);
        const key = orig
          .slice(i * 3, i * 3 + 3)
          .map((v) => Math.round(v * 64))
          .join();
        const hit = count.get(key) ?? { n: 0, c: new Color().fromArray(orig, i * 3) };
        hit.n++;
        count.set(key, hit);
      }
      list.push({ attr, orig, main: new Color() });
    });
    const main = [...count.values()].sort((a, b) => b.n - a.n)[0]?.c;
    if (!main) return;
    for (const d of list) d.main.copy(main);
    this.dyes.set(name, list);
  }

  /**
   * 小東西換色：每個頂點照它跟主色的明暗比例，塗成新顏色（陰影、比較亮的那幾面都留著）。
   * hex 是空字串就換回原色
   */
  private dye(name: string, hex: string): void {
    const target = hex ? new Color(`#${hex}`) : null;
    for (const { attr, orig, main } of this.dyes.get(name) ?? []) {
      const lumMain = luminance(main.r, main.g, main.b) || 1;
      for (let i = 0; i < attr.count; i++) {
        const [r, g, b] = orig.subarray(i * 3, i * 3 + 3);
        if (!target) {
          attr.setXYZ(i, r, g, b);
          continue;
        }
        const k = luminance(r, g, b) / lumMain;
        attr.setXYZ(
          i,
          Math.min(1, target.r * k),
          Math.min(1, target.g * k),
          Math.min(1, target.b * k),
        );
      }
      if ('isInterleavedBufferAttribute' in attr) attr.data.needsUpdate = true;
      else attr.needsUpdate = true;
    }
  }

  private morph(name: string, on: boolean): void {
    for (const mesh of this.morphs) {
      const i = mesh.morphTargetDictionary?.[name];
      if (i !== undefined && mesh.morphTargetInfluences) mesh.morphTargetInfluences[i] = on ? 1 : 0;
    }
  }
}

const includes = (list: readonly string[], v: string) => list.includes(v);

/** 亮度（線性的 RGB） */
const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
