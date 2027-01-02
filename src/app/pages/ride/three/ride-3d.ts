import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { Hour } from '../../../core/site/daylight';
import type { Outfit } from '../../../core/site/outfit';
import { loadState, sparkling, today } from '../../../core/site/wish-store';
import { I18n } from '../../../core/i18n/i18n';
import { DragonTag } from '../../../shared/dragon/dragon-tag';
import { tryTwice, watchCanvas } from '../../../shared/three/canvas-care';
import { Sfx } from '../../../shared/sfx/sfx';
import type { Plate } from '../../../core/site/visitors';
import type { GhostTrip } from './ghost-riders';
import { HOME_ISLAND, type RideIsland, type RideMode, rideModel } from '../../../core/site/ride';
import { islandMemory } from '../../island/island-memory';
import { rideMemory } from '../ride-memory';
import type { SampleState } from '../../../core/site/charms';
import type { StallSpots } from './koko-stall';
import {
  type CrabState,
  type PlazaState,
  type Foot,
  type Fork,
  type Rhythm,
  type RidePhase,
  RideScene,
  type RideSceneOptions,
  type Snap,
  type Showcase,
  type ShowcaseFocus,
} from './ride-scene';

/** 留著的本島場景和它的 canvas */
let warm: { key: string; scene: RideScene; canvas: HTMLCanvasElement } | null = null;

const dropWarm = (): void => {
  warm?.scene.dispose();
  warm?.canvas.remove();
  warm = null;
};

/**
 * 騎腳踏車的 Angular 外殼：只在瀏覽器裡（@defer 之後）建立 canvas 和場景。
 * 離開這頁時本島的場景只暫停、連 canvas 一起留著（warm），回來直接接上；離島用完就拆掉。
 * 場景跟首頁的島各有一份，手機記憶體不夠、畫布被收走時就丟掉重蓋。
 * 畫面上的按鈕透過這裡的方法操作場景。
 */
@Component({
  selector: 'app-ride-3d',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DragonTag],
  // canvas 是程式建立、會跨頁面重複使用的，樣式不能靠元件封裝的屬性
  encapsulation: ViewEncapsulation.None,
  template: '<app-dragon-tag (follow)="followDragon()" />',
  styles: `
    app-ride-3d {
      display: block;
    }
    app-ride-3d canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }
  `,
})
export class Ride3d {
  readonly island = input.required<RideIsland>();
  /** 玩法（null 是還沒選，腳踏車停著） */
  readonly mode = input<RideMode | null>(null);
  readonly hour = input<Hour>('day');
  /** 史萊姆大量發生中（出發時決定，騎到一半不會變） */
  readonly slimeRush = input(false);
  /** 直的拍（照片 2:3） */
  readonly tall = input(false);
  readonly outfit = input.required<Outfit>();
  /** 換裝面板打開時，騎士要讓出畫面的哪一邊 */
  readonly showcase = input<Showcase | null>(null);
  /** 換裝時鏡頭看整個人，還是蹲低看腳（挑鞋襪） */
  readonly showcaseFocus = input<ShowcaseFocus>('body');

  /** 可以跟著龍飛（看完說明、騎在車上） */
  readonly followable = input(false);
  /** 小舖屋簷下的吊飾，哪些還沒拍到 */
  readonly samples = input<Readonly<Record<string, SampleState>>>({});

  /** 部屋的信箱有沒有沒拆的信；null 是信箱還沒開張 */
  readonly mail = input<boolean | null>(null);

  readonly progress = output<number>();
  readonly phase = output<RidePhase>();
  readonly fork = output<Fork | null>();
  readonly speed = output<number>();
  /** 星星挑戰騎了幾秒；done 是全部吃完了 */
  readonly lap = output<{ seconds: number; done: boolean }>();
  /** 吃了幾顆星星、一共幾顆 */
  readonly stars = output<{ got: number; total: number }>();
  /** 現在能不能拍照（逛島、車子停住了） */
  readonly canPhoto = output<boolean>();
  /** 小螃蟹能不能坐、坐上去了沒 */
  readonly crab = output<CrabState | null>();
  readonly plaza = output<PlazaState | null>();
  readonly seat = output<'can' | 'on' | null>();
  /** 車子停在碼頭，可以進吊飾小舖 */
  readonly shop = output<boolean>();
  /** 車子停在碼頭，隨時可以換裝 */
  readonly pier = output<boolean>();
  /** 車子停在部屋的信箱旁邊、離開了 */
  readonly mailbox = output<boolean>();
  /** 站在小舖櫃檯前：吊飾和摳摳在畫面上的哪裡 */
  readonly stall = output<StallSpots | null>();
  /** 騎回碼頭：這一趟的路線 */
  readonly trip = output<string | null>();
  /** 走過路、也轉過視角了（操作提示可以收起來） */
  readonly walkLearned = output<void>();
  /** 拍照時想往前騎：問要不要結束拍照 */
  readonly askLeave = output<boolean>();
  /** 拍照時按了滑鼠右鍵：相機轉直、轉橫 */
  readonly turn = output<void>();
  /** 寶箱怪跳出來了 */
  readonly mimic = output<void>();
  /** 挑戰模式的節奏 */
  readonly rhythm = output<Rhythm>();
  /** 按快門拍到的照片 */
  readonly snap = output<Snap>();
  /** 龍就在附近，只是不在畫面裡（在畫面裡的時候，按鈕掛在牠身上） */
  readonly overhead = output<boolean>();
  /** 開始跟著龍飛、回到車子旁邊了 */
  readonly aloft = output<boolean>();
  /** 附近有多少海、多少樹（環境音用） */
  readonly surroundings = output<{ sea: number; leaves: number }>();
  /** 模型載好、開始畫了 */
  readonly ready = output<void>();
  /** 載不起來、或騎到一半畫布被收走：原因（給回報問題的人抄） */
  readonly failed = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private scene: RideScene | null = null;
  /** 這個元件已經拆掉了 */
  private gone = false;
  private readonly tag = viewChild.required(DragonTag);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const sfx = inject(Sfx);
    const i18n = inject(I18n);
    const options = (island: RideIsland): RideSceneOptions => ({
      island,
      model: rideModel(island),
      sail: island !== HOME_ISLAND,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      slimeRush: this.slimeRush(),
      onProgress: (r) => this.progress.emit(r),
      audio: () => (sfx.on() && sfx.awake() ? sfx.output() : null),
      onPhase: (p) => this.phase.emit(p),
      onFork: (f) => this.fork.emit(f),
      onSpeed: (kmh) => this.speed.emit(kmh),
      onLap: (seconds, done) => this.lap.emit({ seconds, done }),
      onStars: (got, total) => this.stars.emit({ got, total }),
      onCanPhoto: (can) => this.canPhoto.emit(can),
      onCrab: (state) => this.crab.emit(state),
      onPlaza: (state) => this.plaza.emit(state),
      onSeat: (state) => this.seat.emit(state),
      onShop: (near) => this.shop.emit(near),
      onPier: (parked) => this.pier.emit(parked),
      onMailbox: (near) => this.mailbox.emit(near),
      onStall: (spots) => this.stall.emit(spots),
      onTrip: (route) => this.trip.emit(route),
      onWalkLearned: () => this.walkLearned.emit(),
      onAskLeave: (stray) => this.askLeave.emit(stray),
      onTurn: () => this.turn.emit(),
      onMimic: () => this.mimic.emit(),
      onSnap: (shot) => this.snap.emit(shot),
      onRhythm: (r) => this.rhythm.emit(r),
      onDragon: (spot) => this.tag().place(spot),
      onOverhead: (near) => this.overhead.emit(near),
      onAloft: (on) => this.aloft.emit(on),
      onPuliu: () => sfx.play('puliu'),
      onSurroundings: (a) => this.surroundings.emit(a),
    });
    const dress = (scene: RideScene) => {
      scene.setMode(this.mode());
      scene.setSparkle(sparkling(loadState(), today()));
      scene.setOutfit(this.outfit());
      scene.setTall(this.tall());
      scene.setMail(this.mail());
      scene.setFollowable(this.followable());
      scene.setStallSign(i18n.t().ride.plaza.stall);
      scene.setCrabCoin(i18n.t().ride.crab.coin);
      scene.setPuliu(i18n.t().island.puliu.awake);
      scene.setSamples(this.samples());
      scene.setShowcase(this.showcase(), this.showcaseFocus());
    };
    /** 蓋一座新的，或接上留著的那座 */
    const open = async (island: RideIsland, key: string) => {
      if (this.gone) throw new Error('已經離開這頁');
      if (warm && (warm.key !== key || !warm.scene.alive)) rideMemory.drop();
      if (warm) {
        const { scene, canvas } = warm;
        this.host.prepend(canvas);
        this.scene = scene;
        dress(scene);
        await scene.resume(options(island), this.hour());
        return { scene, canvas };
      }
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      this.host.prepend(canvas);
      try {
        const scene = (this.scene = new RideScene(canvas, options(island)));
        dress(scene);
        scene.setHour(this.hour());
        await scene.load();
        // 載入途中畫布被手機收走：蓋好了也畫不出來，當作失敗，讓出空間再試
        if (!this.gone && !scene.alive) throw new Error('WebGL context lost');
        return { scene, canvas };
      } catch (err) {
        this.scene?.dispose();
        this.scene = null;
        canvas.remove();
        throw err;
      }
    };
    afterNextRender(async () => {
      const island = this.island();
      const key = rideMemory.key(island, this.slimeRush());
      try {
        const { scene, canvas } = await tryTwice(
          () => open(island, key),
          () => islandMemory.drop(),
        );
        if (this.scene !== scene) return; // 載入途中已經離開這頁
        if (scene.keepable) {
          warm = { key, scene, canvas };
          rideMemory.keep({ key, alive: () => scene.alive, drop: dropWarm });
        }
        const observer = new ResizeObserver(() => scene.resize());
        observer.observe(canvas);
        const unwatch = watchCanvas(canvas, () => {
          this.scene = null;
          if (warm?.scene === scene) rideMemory.drop();
          else scene.dispose();
          this.failed.emit('WebGL context lost');
        });
        destroyRef.onDestroy(() => {
          observer.disconnect();
          unwatch();
        });
        this.ready.emit();
      } catch (err) {
        if (this.gone) return;
        console.warn('騎車的 3D 場景建立失敗', err);
        this.failed.emit(err instanceof Error ? err.message : String(err));
      }
    });
    effect(() => {
      const hour = this.hour();
      this.scene?.setHour(hour);
    });
    effect(() => {
      const outfit = this.outfit();
      this.scene?.setOutfit(outfit);
    });
    effect(() => {
      const mode = this.showcase();
      const focus = this.showcaseFocus();
      this.scene?.setShowcase(mode, focus);
    });
    effect(() => {
      const mode = this.mode();
      this.scene?.setMode(mode);
    });
    effect(() => {
      const tall = this.tall();
      this.scene?.setTall(tall);
    });
    effect(() => {
      const on = this.followable();
      this.scene?.setFollowable(on);
    });
    effect(() => {
      const states = this.samples();
      this.scene?.setSamples(states);
    });
    effect(() => {
      const words = i18n.t().ride.plaza.stall;
      this.scene?.setStallSign(words);
    });
    effect(() => {
      const mail = this.mail();
      this.scene?.setMail(mail);
    });
    effect(() => {
      const coin = i18n.t().ride.crab.coin;
      this.scene?.setCrabCoin(coin);
    });
    effect(() => {
      const word = i18n.t().island.puliu.awake;
      this.scene?.setPuliu(word);
    });
    destroyRef.onDestroy(() => {
      this.gone = true;
      if (this.scene && this.scene === warm?.scene) this.scene.pause();
      else this.scene?.dispose();
      this.scene = null;
    });
  }

  /** 鏡頭跟著龍飛、下車回到腳踏車旁邊 */
  followDragon(): void {
    this.scene?.followDragon();
  }

  leaveDragon(): void {
    this.scene?.leaveDragon();
  }

  /** 別的訪客騎過的身影 */
  setGhosts(trips: readonly GhostTrip[]): void {
    void this.scene?.setGhosts(trips);
  }

  /** 鏡頭移到小舖的櫃檯前面（小舖沒載到是 false）、回到車子後面 */
  enterShop(): boolean {
    return this.scene?.enterShop() ?? false;
  }

  /** 碼頭的小舖擺好了（載不到也算） */
  async whenPierOpen(): Promise<void> {
    await this.scene?.whenPierOpen();
  }

  peekHole(on: boolean): boolean {
    return this.scene?.peekHole(on) ?? false;
  }

  leaveShop(): void {
    this.scene?.leaveShop();
  }

  kokoSays(away: boolean): void {
    this.scene?.kokoSays(away);
  }

  kokoSlips(): void {
    this.scene?.kokoSlips();
  }

  /** 摳摳掏出這種吊飾（該出聲的時候叫 onSound），演完才結束 */
  giveCharm(id: string, onSound: () => void): Promise<void> {
    return this.scene?.giveCharm(id, onSound) ?? Promise.resolve();
  }

  skipGive(): void {
    this.scene?.skipGive();
  }

  /** 島民證的大頭照（jpg 的 data 網址）；騎士還沒載好是 null */
  portrait(): string | null {
    return this.scene?.portrait()?.toDataURL('image/jpeg', 0.9) ?? null;
  }

  /** 吊飾架上的牌子，第一塊是自己的 */
  admirePlate(on: boolean): boolean {
    return this.scene?.admirePlate(on) ?? false;
  }

  setPlates(plates: readonly Plate[]): void {
    this.scene?.setPlates(plates);
  }

  setPedal(on: boolean): void {
    this.scene?.setPedal(on);
  }

  setBrake(on: boolean): void {
    this.scene?.setBrake(on);
  }

  /** 挑戰模式踩一腳 */
  stroke(foot: Foot): void {
    this.scene?.stroke(foot);
  }

  choose(index: number): void {
    this.scene?.choose(index);
  }

  skipIntro(): void {
    this.scene?.skipIntro();
  }

  shutter(): void {
    this.scene?.shutter();
  }

  enterPhoto(): void {
    this.scene?.enterPhoto();
  }

  leavePhoto(): void {
    this.scene?.leavePhoto();
  }

  zoom(step: number): void {
    this.scene?.zoom(step);
  }

  /** 邊騎邊自拍（開、關）和按快門 */
  setRideSelfie(on: boolean): void {
    this.scene?.setRideSelfie(on);
  }

  /** 坐上小螃蟹、下來 */
  toggleCrab(): void {
    this.scene?.toggleCrab();
  }

  /** 下車逛骰子廣場、走回腳踏車；走路、丟骰子許願、廣場閃閃發光 */
  togglePlaza(): void {
    this.scene?.togglePlaza();
  }

  toggleSeat(): void {
    this.scene?.toggleSeat();
  }

  /** 下車走路：x 往右、y 往前（畫面上的方向） */
  walkInput(x: number, y: number): void {
    this.scene?.walkInput(x, y);
  }

  throwDice(roll: number, onReveal: () => void): void {
    this.scene?.throwDice(roll, onReveal);
  }

  setSparkle(on: boolean): void {
    this.scene?.setSparkle(on);
  }

  rideShutter(): void {
    this.scene?.rideShutter();
  }

  /** 拍照時轉過來自拍，或轉回去看前面 */
  setSelfie(on: boolean): void {
    this.scene?.setSelfie(on);
  }

  /** 從碼頭再出發：fresh 是重新開始（星星擺回去），不然是繼續找 */
  rideAgain(): void {
    this.scene?.rideAgain();
  }
}
