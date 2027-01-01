import {
  type AnimationAction,
  AnimationMixer,
  CanvasTexture,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  Color,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  type MeshBasicMaterial,
  type Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  type Build,
  BUILDS,
  HEIGHTS,
  ITEMS,
  type Part,
  type Pattern,
  RIDE,
  RULES,
  type RiderModel,
} from '../../../core/site/rider-kit';
import { type Outfit } from '../../../core/site/outfit';
import { drawFace, FACE_H, FACE_W, faceOf } from '../looks/face';
import { Cloth, layCloth } from './fabric';
import { Flutter } from './flutter';
import { type Bones, reach } from './limb';
import { type Drape, type Seat, Skirt, SKIRTS } from './skirt';
import type { Blend, PerHour } from '../../../shared/three/sky-cycle';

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
/** 披風：會飄，披上時鼓出來的衣服要先收起來 */
const CAPE = 'Wear_Cape';
export const SIT_HIP = 0.5;
/** 腳踏車的椅墊和車架（騎士自己的座標，從模型量的）：騎車時裙子不能穿過去 */
const SADDLE: Record<RiderModel, Seat> = {
  kid: {
    y: 0.43,
    edge: -0.05,
    frame: [
      [0, 0.29],
      [0.05, 0.31],
      [0.1, 0.36],
      [0.15, 0.45],
      [0.2, 0.55],
    ],
  },
  woman: {
    y: 0.79,
    edge: -0.1,
    frame: [
      [0, 0.48],
      [0.1, 0.51],
      [0.15, 0.55],
      [0.2, 0.6],
      [0.25, 0.7],
    ],
  },
  man: {
    y: 0.79,
    edge: -0.1,
    frame: [
      [0, 0.48],
      [0.1, 0.51],
      [0.15, 0.55],
      [0.2, 0.6],
      [0.25, 0.7],
    ],
  },
};
/** 踩一圈分幾格算裙子的樣子，中間用混的 */
const TURN_STEPS = 12;
/** 走一輪前進多遠：身高（eye）的幾倍（量兩隻腳前後擺多開） */
const STRIDE = 0.75;
/** 揮手：右手的上臂、前臂往哪邊伸（騎士自己的座標，-x 是右手邊），前臂左右擺多大、一秒擺幾下 */
const WAVE = {
  upper: new Vector3(-0.75, 0.65, 0.1).normalize(),
  sway: 0.55,
  beat: 2.2,
};
/** 大腿多粗（頭頂高度的幾倍）：坐著時手要墊多高 */
const THIGH = 0.12;
/** 晚上：材質不吃光，自己把顏色乘暗一點、偏藍一點，才跟月光下的島搭得起來 */
const TINT: PerHour<Color> = {
  day: new Color(1, 1, 1),
  dusk: new Color(0.94, 0.72, 0.64),
  night: new Color(0.4, 0.45, 0.66),
  dawn: new Color(0.96, 0.86, 0.87),
};
export const riderTint = (m: Blend): Color => TINT[m.a].clone().lerp(TINT[m.b], m.k);

/** 一件可以染色的小東西：頂點顏色的原本樣子、主色（出現最多次的那個顏色） */
interface Dye {
  readonly attr: BufferAttribute | InterleavedBufferAttribute;
  readonly orig: Float32Array;
  readonly main: Color;
}

/**
 * 騎腳踏車的人（模型、衣服是「六夏箱庭」交接的，見 tools/ride-kit/README.md）。
 * 臉是畫出來的（looks/face.ts），花紋鋪在衣服上（fabric.ts）；身高是整個人縮放，體型是骨頭旁邊的肉變粗變細（shape）。
 * 模型裡所有衣服都穿在身上，換裝就是把沒穿的藏起來；顏色改材質 outfit_*。
 * 身上的小東西（背包、圍巾…）的顏色畫在頂點上，換色改頂點顏色（dye）。
 * 材質不吃光（unlit、平塗），天色變了自己染一層（setTint）。
 * 人和車的原點一樣（兩輪中間的地面、朝 +z），直接放進車子裡就坐好了。
 */
export class Rider {
  readonly root: Object3D;
  /** 沒縮放時頭頂大概多高（公尺，坐在車上） */
  private readonly eyeUp: number;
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
  /** 現在畫的是哪張臉（一樣就不重畫） */
  private faceDrawn = '';
  /** 上衣、下身的花布：第一次挑花紋時才做 */
  private readonly cloths = new Map<string, Cloth>();
  /** 骨架，和它本來的樣子（調體型時從這裡重新算） */
  private readonly skeletons = new Map<Skeleton, Matrix4[]>();
  private shaped: Build = BUILDS[1];
  /** 身上的小東西 → 它的頂點顏色（換色用） */
  private readonly dyes = new Map<string, Dye[]>();
  private readonly tint = new Color(1, 1, 1);
  private extra = false;
  /** 走路的程度：0 是站著、1 是在走 */
  private pace = 0;
  /** 程式另外擺過的骨頭（揮手、坐著時的腳），和動畫給的姿勢 */
  private bent: [Object3D, Quaternion][] = [];
  private readonly flutter = new Flutter();
  /** 現在穿的裙子：null 是沒穿，undefined 是換過穿搭還沒看 */
  private skirt?: Skirt | null = null;
  /** 裙子在每個姿勢的樣子：第一次擺到那個姿勢才算 */
  private readonly drapes = new Map<string, Drape>();
  /** 下一次眨眼還有幾秒；正在閉眼的話是負的 */
  private blink = 2;

  constructor(
    gltf: GLTF,
    readonly model: RiderModel = 'kid',
  ) {
    this.root = gltf.scene;
    this.take(this.root);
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
    this.eyeUp = head ? head.getWorldPosition(new Vector3()).y + 0.08 : 1.4;
  }

  /** 接上後來做的髮型、衣服：網格借過來，改掛在這個人自己的骨頭上 */
  addExtra(gltf: GLTF): void {
    if (this.extra) return;
    this.extra = true;
    const bones = new Map(
      [...this.skeletons.keys()].flatMap((s) => s.bones).map((b) => [b.name, b]),
    );
    const skeletons = new Map<Skeleton, Skeleton>();
    const pieces = [...gltf.scene.children].filter((o) => PIECE.test(o.name));
    for (const piece of pieces) {
      piece.visible = false;
      this.root.add(piece);
      piece.traverse((o) => {
        if (!(o instanceof SkinnedMesh)) return;
        const own = o.skeleton;
        let mine = skeletons.get(own);
        if (!mine) {
          mine = new Skeleton(
            own.bones.map((b) => bones.get(b.name) ?? b),
            own.boneInverses,
          );
          skeletons.set(own, mine);
        }
        o.bind(mine, o.bindMatrix);
      });
      this.take(piece);
    }
    const now = this.shaped;
    this.shaped = BUILDS[1];
    this.shape(now); // 新來的骨架也要照現在的體型
  }

  /** 收下一批網格：記住哪一塊是哪件衣服、哪個材質上什麼色、有哪些變形和骨架 */
  private take(root: Object3D): void {
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.frustumCulled = false; // 骨頭動了，包圍盒沒跟著變，會被誤切掉
      o.castShadow = true;
      const m = o.material as MeshBasicMaterial;
      m.toneMapped = false; // 平塗，顏色跟原圖一樣
      if (!this.base.has(m)) {
        this.base.set(m, m.color.clone());
        m.color.multiply(this.tint);
      }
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
      if (o instanceof SkinnedMesh)
        this.skeletons.set(
          o.skeleton,
          o.skeleton.boneInverses.map((m) => m.clone()),
        );
    });
    root.traverse((o) => {
      if (PIECE.test(o.name) && !this.pieces.has(o.name) && !this.pieces.has(o.parent?.name ?? ''))
        this.pieces.set(o.name, o);
    });
    for (const [name, piece] of this.pieces)
      if (/^(Wear|Face)_/.test(name) && !this.dyes.has(name)) this.readDye(name, piece);
  }

  /** 頭頂大概多高（公尺，坐在車上）：拍照時的眼睛、換裝時鏡頭看哪裡 */
  get eye(): number {
    return this.eyeUp * this.root.scale.y;
  }

  /** 換裝：照 outfit.pick 顯示衣服、上色、鋪花紋、畫臉、調變形和身形 */
  setOutfit(o: Outfit): void {
    this.skirt?.wear([]);
    this.skirt = undefined;
    this.drapes.clear();
    const opt = (part: Part) => ITEMS[part][o.pick[part]] ?? ITEMS[part][0];
    // 新髮型、新衣服萬一沒載到，先穿第一個選項，不要光著
    const worn = (part: Part) => {
      const { value } = opt(part);
      return !value || this.pieces.has(value) ? value : ITEMS[part][0].value;
    };
    const id = Object.fromEntries(WEARABLE.map((k) => [k, worn(k)])) as Record<
      (typeof WEARABLE)[number],
      string
    >;
    if (includes(RULES.noBottom, id.top)) id.bottom = ''; // 洋裝：不穿下身
    const on = new Set(Object.values(id));
    for (const [name, obj] of this.pieces) obj.visible = on.has(name);
    this.paint('skin', opt('skin').value);
    this.paint('hair', opt('hair_color').value);
    const color = (k: 'top' | 'bottom' | 'shoes') =>
      opt(`${k}_color`).value || opt(k).color || 'ffffff';
    this.paint('shoes', color('shoes'));
    for (const k of ['top', 'bottom'] as const)
      this.print(k, id[k], opt(`${k}_pattern`).value as Pattern, color(k));
    this.paint('socks', opt('socks').color ?? 'ffffff');
    const wear = opt('wear');
    if (wear.value) this.dye(wear.value, wear.fixed ? '' : opt('wear_color').value);
    const glasses = opt('glasses');
    if (glasses.color) this.dye(glasses.value, opt('glasses_color').value, true);
    const squash =
      includes(RULES.coversHair, id.hat) || (id.hat && includes(RULES.bigHair, id.hair));
    this.morph('under_hat', !!squash);
    this.morph('under_cape', wear.value === CAPE);
    this.morph('snug', id.hair === 'Hair_Buzz');
    this.morph('in_shoes', includes(RULES.closedShoes, id.shoes));
    this.morph('under_pants', includes(RULES.longPants, id.bottom));
    this.drawFace(o);
    this.root.scale.setScalar(HEIGHTS[o.pick.height] ?? 1);
    this.shape(BUILDS[o.pick.build] ?? BUILDS[1]);
  }

  /** 畫臉：眼睛、嘴巴、跟著髮色的眉毛 */
  private drawFace(o: Outfit): void {
    const face = this.face;
    if (!face) return;
    const look = faceOf(o.pick);
    const key = Object.values(look).join();
    if (key === this.faceDrawn) return;
    this.faceDrawn = key;
    let t = face.map;
    if (!(t instanceof CanvasTexture)) {
      t?.dispose();
      const canvas = document.createElement('canvas');
      canvas.width = FACE_W;
      canvas.height = FACE_H * 2;
      t = new CanvasTexture(canvas);
      t.flipY = false;
      t.colorSpace = SRGBColorSpace;
      if (this.faceUv) {
        t.offset.copy(this.faceUv.offset);
        t.repeat.copy(this.faceUv.repeat);
        t.rotation = this.faceUv.rotation;
        t.center.copy(this.faceUv.center);
      }
      face.map = t;
      face.needsUpdate = true;
    }
    drawFace((t.image as HTMLCanvasElement).getContext('2d')!, look);
    t.needsUpdate = true;
  }

  /** 上衣或下身的布：素色就直接上色；有花紋就把顏色畫進花布，材質留白 */
  private print(zone: 'top' | 'bottom', piece: string, pattern: Pattern, color: string): void {
    let cloth = this.cloths.get(zone);
    if (pattern) {
      if (!cloth) this.cloths.set(zone, (cloth = new Cloth()));
      cloth.draw(pattern, color);
      this.pieces.get(piece)?.traverse((o) => {
        if (o instanceof SkinnedMesh && (o.material as MeshBasicMaterial).name === `outfit_${zone}`)
          layCloth(o, piece, this.eyeUp);
      });
    }
    const map = pattern ? cloth!.texture : null;
    for (const m of this.paints.get(zone) ?? []) {
      if (!!m.map !== !!map) m.needsUpdate = true;
      m.map = map;
    }
    this.paint(zone, pattern ? 'ffffff' : color);
  }

  /**
   * 體型：每根骨頭旁邊的肉往外撐或往內縮，骨頭長度、關節的位置不動，所以手還握著把手、腳還踩著踏板。
   * 衣服跟身體用同一副骨架，會一起變。只改骨架的「反矩陣」一次，之後每一格不用多算
   */
  private shape(b: Build): void {
    if (b === this.shaped) return;
    this.shaped = b;
    const wide = (bone: string): readonly [number, number] => {
      if (bone === 'Chest') return b.chest;
      if (bone === 'Spine') return b.belly;
      if (bone === 'Hips') return b.hips;
      if (/^(Shoulder|UpperArm|LowerArm)/.test(bone)) return [b.arm, b.arm];
      if (/^(UpperLeg|LowerLeg)/.test(bone)) return [b.leg, b.leg];
      return [1, 1];
    };
    const scale = new Matrix4();
    for (const [skeleton, rest] of this.skeletons)
      skeleton.bones.forEach((bone, i) => {
        const [x, z] = wide(bone.name);
        skeleton.boneInverses[i].copy(rest[i]).premultiply(scale.makeScale(x, 1, z));
      });
  }

  /** 材質不吃光，天色變了自己染一層（白色是原本的樣子） */
  setTint(tint: Color): void {
    if (tint.equals(this.tint)) return;
    this.tint.copy(tint);
    for (const [m, day] of this.base) m.color.copy(day).multiply(tint);
  }

  /** 騎車的姿勢。crank：曲柄轉到幾弧度；steer：把手（正＝往左）；stand：停車撐地 0～1 */
  ride(crank: number, steer = 0, stand = 0): void {
    this.restBent();
    const t = (((crank / (Math.PI * 2)) % 1) + 1) % 1;
    this.skirtOnBike(t, stand);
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
    this.restBent();
    this.skirt?.wear([]);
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
    this.restBent();
    for (const name of [...RIDE_CLIPS, ...FOOT_CLIPS]) this.act[name].setEffectiveWeight(0);
    const seat = { y: SIT_HIP, edge: SIT[this.model].edge };
    const draped = this.drape('SitIdle', 0, seat);
    for (const name of SIT_CLIPS) this.act[name].setEffectiveWeight(name === clip ? 1 : 0);
    const a = this.act[clip];
    const length = a.getClip().duration;
    a.time = clip === 'SitIdle' ? time % length : Math.min(time, length);
    this.mixer.update(0);
    // 手放在大腿上：腿比較粗的體型，手跟著墊高，才不會陷進腿裡
    const t = a.time / length;
    const down = clip === 'SitIdle' ? 1 : clip === 'SitDown' ? t : 1 - t;
    const settled = clip === 'SitIdle' ? 1 : 1 - this.sitAhead(clip, t) / SIT[this.model].slide;
    this.skirt?.wear([
      [draped, settled],
      [null, 1 - settled],
    ]);
    const thick = Math.max(0, this.shaped.leg - 1) * THIGH * this.eye;
    this.lift(['UpperArm', 'LowerArm', 'Hand'], thick * down);
  }

  /** 裙子在某個動作的某一刻的樣子（沒穿裙子就是 null）。會動到動作的權重，要在擺姿勢之前叫 */
  private drape(clip: 'Ride' | 'RideStop' | 'SitIdle', time: number, seat: Seat): Drape | null {
    if (this.skirt === undefined) this.skirt = this.findSkirt();
    if (!this.skirt) return null;
    const key = `${clip} ${time}`;
    let drape = this.drapes.get(key);
    if (!drape) {
      for (const a of Object.values(this.act)) a.setEffectiveWeight(0);
      this.act[clip].setEffectiveWeight(1).time = time;
      this.mixer.update(0);
      this.drapes.set(key, (drape = this.skirt.drape(seat)));
    }
    return drape;
  }

  private findSkirt(): Skirt | null {
    const worn = [...this.pieces].filter(([, o]) => o.visible);
    const skirt = worn.find(([n]) => SKIRTS.includes(n));
    if (!skirt) return null;
    const isSkin = (m: SkinnedMesh) => (m.material as MeshBasicMaterial).name === 'outfit_skin';
    const shoes = worn.filter(([n]) => /^(Shoes|Socks)_/.test(n)).flatMap(([, o]) => meshesOf(o));
    return new Skirt(meshesOf(skirt[1]), [...meshesOf(this.root, isSkin), ...shoes], this.root);
  }

  /** 騎車時的裙子：踩到哪（t：一圈的幾成）就換成那一格的樣子，停車時慢慢換成停車的樣子 */
  private skirtOnBike(t: number, stand: number): void {
    if (this.skirt === null) return;
    const seat = SADDLE[this.model];
    const at = t * TURN_STEPS;
    const k = Math.floor(at);
    const step = (n: number) => this.drape('Ride', (n % TURN_STEPS) / TURN_STEPS, seat);
    const mix: [Drape | null, number][] = [];
    if (stand < 1)
      mix.push([step(k), (1 - at + k) * (1 - stand)], [step(k + 1), (at - k) * (1 - stand)]);
    if (stand > 0) mix.push([this.drape('RideStop', 0, seat), stand]);
    this.skirt?.wear(mix);
  }

  /**
   * 坐著時把腳抬高（公尺，負的是放低）：身高調過的人，椅子一樣高，
   * 臀部對準椅面，腳就會踩進地裡或懸空，要彎一下膝蓋踩回地面。sit 之後叫
   */
  liftFeet(up: number): void {
    this.lift(['UpperLeg', 'LowerLeg', 'Foot'], up);
  }

  /** 兩隻手（或兩隻腳）往上抬 up 公尺，手掌、腳掌的方向不變 */
  private lift(names: readonly string[], up: number): void {
    if (Math.abs(up) < 1e-3) return;
    this.root.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const limb = names.flatMap((n) => this.root.getObjectByName(n + side) ?? []);
      if (limb.length < 3) return;
      this.bent.push(...limb.map((b): [Object3D, Quaternion] => [b, b.quaternion.clone()]));
      const end = limb[2];
      const flat = end.getWorldQuaternion(new Quaternion());
      const goal = end.getWorldPosition(new Vector3());
      goal.y += up;
      reach(limb as unknown as Bones, goal);
      const parent = end.parent!.getWorldQuaternion(new Quaternion()).invert();
      end.quaternion.copy(parent.multiply(flat));
    }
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
    this.restBent();
    const sway = Math.sin(t * WAVE.beat * Math.PI * 2) * WAVE.sway;
    const to = [WAVE.upper, new Vector3(sway - 0.1, 1, 0.1).normalize()];
    const body = this.root.getWorldQuaternion(new Quaternion());
    this.bent = arm.map((bone) => [bone, bone.quaternion.clone()]);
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

  private restBent(): void {
    for (const [bone, rest] of this.bent) bone.quaternion.copy(rest);
    this.bent = [];
  }

  /** 每一格叫一次：披風照移動的速度飄（animate 是 false 就垂著）、偶爾眨個眼 */
  update(dt: number, animate = true): void {
    if (this.pieces.get(CAPE)?.visible) {
      const { fly, waveA, waveB } = animate
        ? this.flutter.update(this.root, dt)
        : this.flutter.rest();
      this.morph('fly', fly);
      this.morph('wave_a', waveA);
      this.morph('wave_b', waveB);
    }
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
      m.color.multiply(this.tint);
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
   * hex 是空字串就換回原色；onlyMain 是只換主色那幾面（眼鏡換鏡框，太陽眼鏡的鏡片不動）
   */
  private dye(name: string, hex: string, onlyMain = false): void {
    const target = hex ? new Color(`#${hex}`) : null;
    for (const { attr, orig, main } of this.dyes.get(name) ?? []) {
      const lumMain = luminance(main.r, main.g, main.b) || 1;
      for (let i = 0; i < attr.count; i++) {
        const [r, g, b] = orig.subarray(i * 3, i * 3 + 3);
        const other = Math.abs(r - main.r) + Math.abs(g - main.g) + Math.abs(b - main.b) > 0.01;
        if (!target || (onlyMain && other)) {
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

  /** 變形開多少：0 或 false 是沒有，1 或 true 是全開 */
  private morph(name: string, k: number | boolean): void {
    for (const mesh of this.morphs) {
      const i = mesh.morphTargetDictionary?.[name];
      if (i !== undefined && mesh.morphTargetInfluences) mesh.morphTargetInfluences[i] = +k;
    }
  }
}

/** 底下的蒙皮網格 */
function meshesOf(
  root: Object3D,
  want: (mesh: SkinnedMesh) => boolean = () => true,
): SkinnedMesh[] {
  const found: SkinnedMesh[] = [];
  root.traverse((o) => {
    if (o instanceof SkinnedMesh && want(o)) found.push(o);
  });
  return found;
}

const includes = (list: readonly string[], v: string) => list.includes(v);

/** 亮度（線性的 RGB） */
const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
