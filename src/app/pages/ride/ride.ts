import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { postcardKey, Postcards } from '../../core/site/postcards';
import { ORIGIN } from '../../core/i18n/langs';
import {
  bestRuns,
  canSail,
  CHALLENGE_PARAM,
  challengeValue,
  formatTime,
  HOME_ISLAND,
  isRideIsland,
  lastIsland,
  MODE_PARAM,
  parseChallenge,
  parseMode,
  pickIsland,
  RIDE_SPOTS,
  RIDE_STAMPS,
  type RideMode,
  rideProgress,
  type RideSpot,
} from '../../core/site/ride';
import { Icon } from '../../shared/icon';
import { Journal } from '../../shared/journal/journal';
import { Menu } from '../../shared/menu/menu';
import { Music } from '../../shared/music/music';
import { MusicButton } from '../../shared/music/music-button';
import { NowPlaying } from '../../shared/music/now-playing';
import { Sfx } from '../../shared/sfx/sfx';
import { SfxButton } from '../../shared/sfx/sfx-button';
import { type Outfit, outfitMemory } from '../../core/site/outfit';
import { composePostcard } from './postcard';
import { Ride3d } from './three/ride-3d';
import type { Foot, Fork, Rhythm, RidePhase, Showcase } from './three/ride-scene';
import { RideModes } from './modes/ride-modes';
import { RideRhythm } from './rhythm/ride-rhythm';
import { Wardrobe } from './wardrobe/wardrobe';
import { ThemeButton } from '../../shared/theme/theme-button';

/**
 * 騎腳踏車：首頁點門口的腳踏車騎本島（/ride/home/），點小帆船出海去別的島。
 * 整個畫面是 3D 場景，上面疊一層操作介面：左上回家、右上時速，下面是岔路的路牌、踩踏板按鈕，
 * 騎回碼頭時問要回家還是再騎一圈。3D 載好之前（和預渲染出來的 HTML）只看得到載入畫面。
 * 只能白天騎（首頁天黑了就不給牽車、不給出海），這裡沒有日夜切換。
 *
 * 兩種玩法：一上岸先選（網址有 ?mode= 或挑戰連結就直接開始）。
 * - 逛島：按住踩踏板，騎到打卡點拍明信片；騎回碼頭就算逛完一圈
 * - 挑戰：吃星星比時間；左右腳輪流踩（A／← 和 D／→，手機是兩顆按鈕），節奏越穩越快
 * 本島兩種都完成過，首頁的小帆船才會出海（rideProgress）。
 *
 * 網址沒有指定島（/ride/，首頁的小帆船連到這裡）就是「出海」：瀏覽器抽一座跟上次不一樣的島，
 * 換成那座島的網址（不留在上一頁的紀錄裡）。抽的時候畫面跟載入中一樣，看起來就是船還在開。
 *
 * 星星挑戰：路上擺著星星，右上角是碼表和吃了幾顆，岔路的路牌標著那條路還有幾顆。吃完最後一顆就出成績，
 * 比最佳紀錄（記在瀏覽器）；可以把成績做成挑戰連結丟給朋友，朋友打開 /ride/<島>/?challenge=…
 * 就開往同一座島，畫面上掛著要打敗的時間。還沒吃完就回到碼頭，可以掉頭繼續找或重新開始。
 *
 * 騎到打卡點：車子停下來，畫面變成取景框，看清楚景色再按快門。白光一閃，照片合成明信片，
 * 收進旅行手帳（右上角的書本鈕），左下角跳出一張小明信片。拍過的打卡點不會硬停，快到時問要不要再拍一張。
 *
 * 換裝（右上角 👕）：選男生女生，帽子、上衣、褲子、鞋子和車子各自挑款式、挑顏色，記在瀏覽器，下次出海還是這一身。
 *
 * 音效（右上角 🔊）：跳上岸的車鈴、吃星星（一顆比一顆高）、選岔路、快門、明信片收進手帳、吃完全部星星的號角。
 */
@Component({
  selector: 'app-ride',
  imports: [
    ThemeButton,
    Menu,
    RouterLink,
    Ride3d,
    RideModes,
    RideRhythm,
    Journal,
    MusicButton,
    NowPlaying,
    SfxButton,
    Wardrobe,
    Icon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ride.html',
  styleUrl: './ride.css',
})
export class RidePage {
  protected readonly i18n = inject(I18n);
  private readonly route = inject(ActivatedRoute);
  protected readonly island = toSignal(
    this.route.paramMap.pipe(
      map((p) => p.get('island')),
      map((s) => (isRideIsland(s) ? s : null)),
    ),
    { requireSync: true },
  );

  /** 朋友丟來的挑戰（秒）：網址的 ?challenge= */
  protected readonly challenge = toSignal(
    this.route.queryParamMap.pipe(map((q) => parseChallenge(q.get(CHALLENGE_PARAM)))),
    { requireSync: true },
  );
  /** 只能白天騎 */
  protected readonly night = signal(false);
  /** 玩法：挑戰連結一定是挑戰；網址沒指定就等騎的人選（null） */
  protected readonly mode = signal<RideMode | null>(null);
  /** 這座島完成過哪幾種玩法（瀏覽器記得）、這次剛把本島逛完（小帆船可以出海了） */
  protected readonly done = signal<RideMode[]>([]);
  protected readonly unlocked = signal(false);
  protected readonly home = computed(() => this.island() === HOME_ISLAND);
  /** 挑戰模式的節奏：下一腳該踩哪隻、連續踩穩了幾下、剛剛打滑了 */
  protected readonly rhythm = signal<Rhythm>({ next: null, combo: 0, slip: false });
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly progress = signal<number | null>(null);
  protected readonly phase = signal<RidePhase>('sailing');
  protected readonly fork = signal<Fork | null>(null);
  protected readonly speed = signal(0);
  /** 停在哪個打卡點取景、前面有哪個拍過的打卡點可以再拍 */
  protected readonly framing = signal<RideSpot | null>(null);
  protected readonly spotAhead = signal<RideSpot | null>(null);
  /** 手帳裡已經有明信片的打卡點 */
  protected readonly taken = computed(() => {
    const island = this.island();
    if (!island) return [];
    const cards = this.postcards.cards();
    return RIDE_SPOTS[island].filter((spot) => cards.has(postcardKey(island, spot)));
  });
  /** 每拍一張加一，畫面用它重播白光一閃 */
  protected readonly flash = signal(0);
  /** 剛拍到的明信片（左下角秀幾秒） */
  protected readonly snapped = signal<{ url: string; spot: RideSpot; retake: boolean } | null>(
    null,
  );
  /** 這一趟騎了幾秒、吃了幾顆星星 */
  protected readonly lapTime = signal(0);
  protected readonly stars = signal({ got: 0, total: 0 });
  /** 剛吃完全部星星：畫面上方秀成績（按關閉或回到碼頭就收起來，碼頭那張卡也有成績） */
  protected readonly finished = signal(false);
  /** 吃完全部星星的成績：這一趟、之前的最佳紀錄、是不是新紀錄 */
  protected readonly result = signal<{
    seconds: number;
    best: number | null;
    record: boolean;
  } | null>(null);
  /** 挑戰連結複製好了（不支援分享選單的瀏覽器） */
  protected readonly copied = signal(false);
  protected readonly formatTime = formatTime;
  protected readonly canSail = canSail;
  /** 騎士的這一身（伺服器端讀不到瀏覽器的紀錄，就是預設的那一套） */
  protected readonly outfit = signal<Outfit>(outfitMemory.get());
  /** 換裝面板開著：騎士讓出畫面的哪一邊（窄螢幕面板在下面） */
  protected readonly showcase = signal<Showcase | null>(null);
  /** 觸控螢幕：提示文字和按鈕不一樣 */
  protected readonly touch = signal(false);

  protected readonly name = computed(() => {
    const island = this.island();
    return island ? this.i18n.t().ride.islands[island] : '';
  });
  private readonly ride = viewChild(Ride3d);
  private readonly postcards = inject(Postcards);
  private readonly sfx = inject(Sfx);
  private readonly spotIds = computed(() => {
    const island = this.island();
    return island ? (RIDE_SPOTS[island] as readonly string[]) : [];
  });
  private snapTimer: ReturnType<typeof setTimeout> | undefined;
  private finishTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const seo = inject(Seo);
    const router = inject(Router);
    effect(() => {
      const r = this.i18n.t().ride;
      const island = this.island();
      seo.set({
        path: island ? `ride/${island}` : 'ride',
        title: island ? `${r.title}・${this.name()}` : r.title,
        description: r.description,
      });
    });
    const query = inject(ActivatedRoute).snapshot.queryParamMap;
    this.mode.set(this.challenge() ? 'challenge' : parseMode(query.get(MODE_PARAM)));
    afterNextRender(() => {
      const island = this.island();
      if (island) {
        this.done.set(rideProgress.done(island));
        if (island !== HOME_ISLAND) lastIsland.set(island);
        this.postcards.markVisited(island);
        void this.postcards.load();
        return;
      }
      const next = pickIsland(lastIsland.get());
      void router.navigate(['/', this.i18n.lang(), 'ride', next], { replaceUrl: true });
    });
    // 背景音樂跟首頁同一套：從首頁開著音樂出海，換頁也不會斷（騎車只在白天，放白天的歌）
    const music = inject(Music);
    effect(() => music.setNight(this.night()));
    if (typeof matchMedia !== 'undefined') this.touch.set(matchMedia('(pointer: coarse)').matches);
    effect(() => outfitMemory.set(this.outfit()));
  }

  /** 選玩法（或在碼頭換玩法）：新的一趟 */
  protected chooseMode(mode: RideMode): void {
    this.finished.set(false);
    this.result.set(null);
    this.rhythm.set({ next: null, combo: 0, slip: false });
    const again = this.phase() === 'docked';
    this.mode.set(mode);
    if (again) this.ride()?.rideAgain(true);
  }

  /** 完成一種玩法：記下來；本島兩種都完成了，小帆船就可以出海 */
  private complete(mode: RideMode): void {
    const island = this.island();
    if (!island) return;
    const before = canSail(this.done());
    rideProgress.finish(island, mode);
    this.done.set(rideProgress.done(island));
    if (island === HOME_ISLAND && !before && canSail(this.done())) this.unlocked.set(true);
  }

  /** 挑戰模式踩一腳（畫面上的左右腳按鈕） */
  protected stroke(foot: Foot): void {
    this.ride()?.stroke(foot);
  }

  protected toggleWardrobe(): void {
    if (this.showcase()) return this.showcase.set(null);
    this.showcase.set(matchMedia('(max-width: 640px)').matches ? 'bottom' : 'side');
  }

  /** 騎到打卡點：一閃、合成明信片、收進手帳 */
  protected async onSnap({ spot, photo }: { spot: string; photo: HTMLCanvasElement }) {
    const island = this.island();
    if (!island || !(RIDE_SPOTS[island] as readonly string[]).includes(spot)) return;
    const id = spot as RideSpot;
    const r = this.i18n.t().ride;
    const retake = this.postcards.cards().has(postcardKey(island, id));
    this.flash.update((n) => n + 1);
    this.sfx.play('shutter');
    try {
      const image = await composePostcard(photo, {
        place: r.spots[id],
        island: r.islands[island],
        stamp: RIDE_STAMPS[island].icon,
        tint: RIDE_STAMPS[island].tint,
        date: new Date(),
      });
      await this.postcards.save(island, id, image);
    } catch (err) {
      console.warn('明信片做不出來', err);
      return;
    }
    const card = this.postcards.cards().get(postcardKey(island, id));
    if (!card) return;
    this.snapped.set({ url: card.url, spot: id, retake });
    this.sfx.play('card');
    clearTimeout(this.snapTimer);
    this.snapTimer = setTimeout(() => this.snapped.set(null), 3500);
  }

  /** 場景送來的打卡點 id：這座島的才收 */
  protected asSpot(id: string | null): RideSpot | null {
    return id && this.spotIds().includes(id) ? (id as RideSpot) : null;
  }

  protected shutter(): void {
    this.ride()?.shutter();
  }

  protected skipPhoto(): void {
    this.ride()?.skipPhoto();
  }

  protected wantPhoto(spot: RideSpot): void {
    this.spotAhead.set(null);
    this.ride()?.wantPhoto(spot);
  }

  /** 場景送來的計時：吃完全部星星時記成績 */
  protected onLap({ seconds, done }: { seconds: number; done: boolean }): void {
    if (done) seconds = Math.round(seconds * 10) / 10; // 成績只算到 0.1 秒，跟畫面上看到的一樣
    this.lapTime.set(seconds);
    const island = this.island();
    if (!done) {
      if (seconds === 0) this.result.set(null);
      return;
    }
    if (!island) return;
    this.complete('challenge');
    const best = bestRuns.get(island);
    const record = bestRuns.offer(island, seconds);
    this.result.set({ seconds, best, record });
    this.sfx.play('allStars');
    if (record) this.sfx.play('record');
    this.finished.set(true);
    clearTimeout(this.finishTimer);
    this.finishTimer = setTimeout(() => this.finished.set(false), 10000);
  }

  /** 比挑戰快（正）或慢（負）幾秒，寫成一位小數 */
  protected diff(seconds: number, target: number): string {
    return Math.abs(target - seconds).toFixed(1);
  }

  /** 把成績做成挑戰連結：手機叫出分享選單，電腦就複製連結 */
  protected async sendChallenge(seconds: number): Promise<void> {
    const island = this.island();
    if (!island) return;
    const r = this.i18n.t().ride;
    const text = r.timer.share
      .replace('{island}', r.islands[island])
      .replace('{time}', formatTime(seconds));
    const url = `${ORIGIN}/${this.i18n.lang()}/ride/${island}/?${CHALLENGE_PARAM}=${challengeValue(seconds)}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text, url });
      } catch {
        // 取消分享不算錯
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 3000);
    } catch (err) {
      console.warn('挑戰連結複製不了', err);
    }
  }

  protected pedal(on: boolean): void {
    this.ride()?.setPedal(on);
  }

  protected brake(on: boolean): void {
    this.ride()?.setBrake(on);
  }

  /**
   * 選岔路。路牌同時接 pointerdown 和 click：手機上另一根手指按著「踩踏板」時，
   * 瀏覽器不會送出 click（多點觸控），所以手指一碰到路牌就要選；click 留給鍵盤
   */
  protected choose(index: number): void {
    this.ride()?.choose(index);
  }

  /** 路牌換了選擇（點的、方向鍵的都算）就「嗒」一聲 */
  protected onFork(fork: Fork | null): void {
    const before = this.fork();
    const same = (f: Fork) => f.options.map((o) => o.name).join();
    // 同一個路口才算（短的路段可能一個路口直接接下一個，那不是換選擇）
    if (fork && before && same(fork) === same(before) && fork.selected !== before.selected) {
      this.sfx.play('choose');
    }
    this.fork.set(fork);
  }

  /** 從船上、碼頭跳上路（或跳過開場）時按一下車鈴 */
  protected onPhase(phase: RidePhase): void {
    const from = this.phase();
    if (phase === 'riding' && from !== 'photo') this.sfx.play('bell'); // 拍完照繼續騎不算
    // 逛島騎回碼頭：逛完一圈（碼頭是死路，回得來就是繞了一圈）
    if (phase === 'docked' && this.mode() === 'tour') this.complete('tour');
    this.phase.set(phase);
  }

  /** 多吃一顆就「叮」一聲；歸零（重新開始）不出聲 */
  protected onStars(stars: { got: number; total: number }): void {
    if (stars.got > this.stars().got) this.sfx.play('star', stars.got - 1);
    this.stars.set(stars);
  }

  protected skip(): void {
    this.ride()?.skipIntro();
  }

  /** 從碼頭再出發：fresh 是重新開始，不然是掉頭繼續找星星 */
  protected again(fresh = true): void {
    this.finished.set(false);
    this.unlocked.set(false);
    this.ride()?.rideAgain(fresh);
  }

  /** 路牌上的箭頭：往左、往右，差不多直走 */
  protected arrow(turn: number): string {
    if (turn > 0.35) return '←';
    if (turn < -0.35) return '→';
    return '↑';
  }
}
