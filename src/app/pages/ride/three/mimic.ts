import {
  AnimationMixer,
  type AnimationAction,
  Box3,
  LoopOnce,
  LoopRepeat,
  ConeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  BoxGeometry,
  Vector3,
} from 'three';
import { loadMob } from '../../../shared/three/mob-loader';
import type { Candidate } from './photo-facts';

/**
 * 寶箱怪：本島山洞裡的寶箱，被拍照時突然跳出來。
 *
 * 模型：/models/mobs/mimic.glb（從西羅那邊匯出，臉朝 +Z），帶 idle、hop、attack、open_loop 四段動畫：
 * 撲出來放 attack（打開撲過來再關上），接著在洞口放 open_loop（一直開著甩舌頭），退回去放 hop。
 * 沒播動畫時蓋子是開的，所以照寬度縮放（跟島上的寶箱一樣寬），不照高度。
 * 載不到的話，用程式拼一隻代打的：木箱身體、會開合的蓋子、兩排牙齒、舌頭、發光的眼睛。
 *
 * 流程：sleep（蓋著蓋子，看起來就是個寶箱）→ jump（蓋子大開，往鏡頭撲過來）→
 * out（在洞口張嘴咬咬咬、看著鏡頭）→ back（退回去，變回寶箱）→ sleep。
 */
type State = 'sleep' | 'jump' | 'out' | 'back';

/** 撲出來要幾秒、往前撲多遠、在外面待幾秒、退回去幾秒 */
const JUMP = 0.35;
const LUNGE = 3.5; // 跳到洞口外面（寶箱在洞裡深處）
const OUT = 3.5;
const BACK = 0.6;
/** 美術的模型縮放到多寬（島上的寶箱寬 1.1） */
const WIDTH = 1.1;

export class Mimic {
  private state: State = 'sleep';
  private left = 0;
  /** 醒來之後動畫跑了幾秒 */
  since = 0;
  private readonly home = new Vector3();
  /** 箱子正面朝哪（洞口的方向） */
  private readonly yaw: number;
  /** 撲向哪一點（鏡頭在地上的位置） */
  private readonly toward = new Vector3();
  /** 美術模型的動畫（代打的沒有，靠轉蓋子） */
  private readonly mixer: AnimationMixer | null = null;
  private readonly clips = new Map<string, AnimationAction>();
  private playing: AnimationAction | null = null;

  private constructor(
    readonly root: Object3D,
    /** 會開合的蓋子（代打的才有；美術的模型靠動畫開合） */
    private readonly lid: Object3D | null,
    home: Vector3,
    facing: Vector3,
  ) {
    this.home.copy(home);
    this.yaw = Math.atan2(facing.x, facing.z);
    root.position.copy(this.home);
    root.rotation.y = this.yaw;
    const animations = root.children[0]?.animations ?? [];
    if (animations.length) {
      this.mixer = new AnimationMixer(root);
      for (const clip of animations) this.clips.set(clip.name, this.mixer.clipAction(clip));
    }
    this.sleep();
  }

  /** home 是箱底在地上的位置；facing 是洞口的方向（箱子正面朝那邊） */
  static async load(home: Vector3, facing: Vector3): Promise<Mimic> {
    try {
      const model = await loadMob('mimic');
      model.scale.setScalar(WIDTH / new Box3().setFromObject(model).getSize(new Vector3()).x);
      // 原點不一定在箱底：包一層，讓箱底貼地
      model.position.y = -new Box3().setFromObject(model).min.y;
      const root = new Group();
      root.add(model);
      return new Mimic(root, null, home, facing);
    } catch {
      const { root, lid } = standIn(); // 美術的模型還沒來
      return new Mimic(root, lid, home, facing);
    }
  }

  get awake(): boolean {
    return this.state !== 'sleep';
  }

  /** 跳出來到開始退回去之前：洞裡的水晶跟著亮 */
  get glowing(): boolean {
    return this.state === 'jump' || this.state === 'out';
  }

  /** 被拍了：跳出來，撲向 eye */
  wake(eye: Vector3): void {
    if (this.state !== 'sleep') return;
    this.state = 'jump';
    this.left = JUMP;
    this.since = 0;
    const dir = eye.clone().sub(this.home).setY(0);
    const reach = Math.min(LUNGE, Math.max(0, dir.length() - 2));
    this.toward.copy(this.home).addScaledVector(dir.normalize(), reach);
    this.play('attack', false);
  }

  /** 換一段動畫（美術模型才有） */
  private play(name: string, loop: boolean): void {
    const next = this.clips.get(name);
    if (!next || next === this.playing) return;
    this.playing?.stop();
    next
      .reset()
      .setLoop(loop ? LoopRepeat : LoopOnce, Infinity)
      .play();
    next.clampWhenFinished = true;
    this.playing = next;
  }

  /** 拍照時入鏡的候選：睡著時是寶箱（隱藏景點），跳出來了才是寶箱怪 */
  candidate(): Candidate {
    return this.awake
      ? { kind: 'mimic', parts: [this.root] }
      : { kind: 'chest', id: 'chest', parts: [this.root] };
  }

  update(t: number, dt: number, eye: Vector3 | null): void {
    if (this.state === 'sleep') {
      this.mixer?.update(dt);
      return;
    }
    this.left -= dt;
    this.since += dt;
    if (this.left <= 0) {
      if (this.state === 'jump') {
        [this.state, this.left] = ['out', OUT];
      } else if (this.state === 'out') {
        [this.state, this.left] = ['back', BACK];
        this.play('hop', false);
      } else return this.sleep();
    }
    // attack 播完（clampWhenFinished 停在最後一格）就一直開著甩舌頭
    if (
      this.state === 'out' &&
      this.playing?.getClip().name === 'attack' &&
      !this.playing.isRunning()
    )
      this.play('open_loop', true);
    this.mixer?.update(dt);
    const r = this.root;
    let open: number;
    if (this.state === 'jump') {
      // 往前上方撲：拋物線，蓋子一下子大開
      const k = 1 - this.left / JUMP;
      r.position.lerpVectors(this.home, this.toward, MathUtils.smoothstep(k, 0, 1));
      r.position.y += Math.sin(k * Math.PI) * 0.5; // 洞頂不高，跳太高會穿過岩壁
      open = MathUtils.lerp(0.3, 1.9, Math.min(1, k * 2));
    } else if (this.state === 'out') {
      // 在原地蹦蹦跳、咬咬咬
      r.position.copy(this.toward);
      r.position.y += Math.abs(Math.sin(t * 7)) * 0.25;
      open = 0.9 + 0.8 * Math.abs(Math.sin(t * 9));
    } else {
      const k = 1 - this.left / BACK;
      r.position.lerpVectors(this.toward, this.home, MathUtils.smoothstep(k, 0, 1));
      open = MathUtils.lerp(1, 0.25, k);
    }
    // 看著鏡頭（退回去時轉回正面）
    const face = eye ? Math.atan2(eye.x - r.position.x, eye.z - r.position.z) : this.yaw;
    const want = this.state === 'back' ? this.yaw : face;
    r.rotation.y +=
      Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y)) *
      (1 - Math.exp(-dt * 8));
    if (this.lid) this.lid.rotation.x = -open;
  }

  private sleep(): void {
    // 睡著就是一個普通的寶箱：蓋子蓋著不動（美術模型放 idle；代打的把蓋子闔上）
    this.state = 'sleep';
    this.root.position.copy(this.home);
    this.root.rotation.y = this.yaw;
    if (this.lid) this.lid.rotation.x = 0;
    this.play('idle', true);
  }
}

/**
 * 代打的寶箱怪（等美術的模型）：跟島上的寶箱差不多大（寬 1.1、高 0.8），原點在箱底、正面朝 +Z。
 * 蓋子的轉軸在後上緣，rotation.x 越負開越大
 */
function standIn(): { root: Group; lid: Group } {
  const wood = new MeshStandardMaterial({ color: '#A0703F', roughness: 0.8 });
  const band = new MeshStandardMaterial({ color: '#5B4A3A', roughness: 0.5 });
  const mouth = new MeshLambertMaterial({ color: '#5A1020' });
  const tooth = new MeshLambertMaterial({ color: '#FFF8E8' });
  const tongue = new MeshLambertMaterial({ color: '#E0607A' });
  const eye = new MeshStandardMaterial({
    color: '#FFE14D',
    emissive: '#FFB300',
    emissiveIntensity: 1.2,
  });
  const pupil = new MeshLambertMaterial({ color: '#1B1B1B' });
  const add = (parent: Object3D, mesh: Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const root = new Group();
  root.name = 'mimic';
  add(root, new Mesh(new BoxGeometry(1.1, 0.5, 0.7), wood), 0, 0.25, 0);
  for (const x of [-0.4, 0.4])
    add(root, new Mesh(new BoxGeometry(0.1, 0.52, 0.72), band), x, 0.25, 0);
  add(root, new Mesh(new BoxGeometry(0.96, 0.04, 0.58), mouth), 0, 0.49, 0);
  // 下排牙齒（沿著箱子前緣）
  const fang = new ConeGeometry(0.06, 0.16, 6);
  for (let i = 0; i < 6; i++) add(root, new Mesh(fang, tooth), -0.4 + i * 0.16, 0.56, 0.3);
  const tongueMesh = add(root, new Mesh(new SphereGeometry(0.22, 12, 8), tongue), 0, 0.52, 0.32);
  tongueMesh.scale.set(1, 0.25, 1.4);
  // 發光的眼睛：箱子正面
  for (const x of [-0.22, 0.22]) {
    add(root, new Mesh(new SphereGeometry(0.1, 12, 8), eye), x, 0.3, 0.34);
    add(root, new Mesh(new SphereGeometry(0.045, 8, 6), pupil), x, 0.3, 0.42);
  }

  // 蓋子：轉軸在後上緣
  const lid = new Group();
  lid.position.set(0, 0.5, -0.35);
  root.add(lid);
  add(lid, new Mesh(new BoxGeometry(1.12, 0.16, 0.72), wood), 0, 0.08, 0.36);
  add(lid, new Mesh(new BoxGeometry(0.96, 0.03, 0.6), mouth), 0, -0.01, 0.36);
  const upper = new ConeGeometry(0.06, 0.16, 6);
  upper.rotateX(Math.PI); // 上排牙齒朝下
  for (let i = 0; i < 6; i++) add(lid, new Mesh(upper, tooth), -0.4 + i * 0.16, -0.06, 0.66);
  return { root, lid };
}
