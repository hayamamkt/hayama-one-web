import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { CharmCase } from '../../core/site/charms';
import { Photos } from '../../core/site/photos';
import { commentLine } from '../../core/site/photo-lines';
import { nameOf, scorePhoto } from '../../core/site/photo-score';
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
  type RideMode,
  rideProgress,
  isQuietKey,
  SEA_OPEN,
} from '../../core/site/ride';
import { DragonBar } from '../../shared/dragon/dragon-bar';
import { Icon } from '../../shared/icon';
import { Journal } from '../../shared/journal/journal';
import { isSlimeRush, RUSH_PARAM } from '../../core/site/slime-rush';
import { RideGuide } from './guide/ride-guide';
import { Menu } from '../../shared/menu/menu';
import { Notices } from '../../shared/notices/notices';
import { Ambience } from '../../shared/sfx/ambience';
import { Music } from '../../shared/music/music';
import { MusicButton } from '../../shared/music/music-button';
import { NowPlaying } from '../../shared/music/now-playing';
import { Sfx } from '../../shared/sfx/sfx';
import { SfxButton } from '../../shared/sfx/sfx-button';
import { type Outfit, outfitMemory } from '../../core/site/outfit';
import { PhotoCard, type Shot } from './photo-card/photo-card';
import { RideCamera } from './camera/ride-camera';
import { RackMeter } from './meter/rack-meter';
import { rideMemory } from './ride-memory';
import { Ride3d } from './three/ride-3d';
import type {
  CrabState,
  PlazaState,
  Foot,
  Fork,
  Rhythm,
  RidePhase,
  Showcase,
  ShowcaseFocus,
  Snap,
} from './three/ride-scene';
import { RideModes } from './modes/ride-modes';
import { RideWish } from './wish/ride-wish';
import { WalkStick } from './walk/walk-stick';
import { RideRhythm } from './rhythm/ride-rhythm';
import { MAILBOX_PARAM, Mailbox } from '../../core/site/mailbox';
import { MailboxDoor } from '../../shared/mailbox/mailbox-door';
import type { KokoTopic } from '../../core/site/koko-lines';
import { type Ghost, type Plate, Visitors } from '../../core/site/visitors';
import { LeaveGhost } from './ghost/leave-ghost';
import { SHOP_PARAM } from '../../core/site/island';
import { RESIDENT_PARAM, residentOpen, Residents } from '../../core/site/resident';
import { RidePlate } from './plate/ride-plate';
import { type CardClosed, ResidentCard } from './resident/resident-card';
import { StaleNote } from '../../shared/stale-note';
import type { StallSpots } from './three/koko-stall';
import { CharmShop, type CharmStage } from './shop/charm-shop';
import { Wardrobe, type WardrobeTab } from './wardrobe/wardrobe';
import { ThemeButton } from '../../shared/theme/theme-button';
import { Daylight } from '../../core/site/daylight';
import { stampOf } from '../../core/site/stamp';

/** 載入畫面多久（毫秒）沒動靜就給「重試」；比等著色器的期限（ride-scene 的 SHADER_WAIT）長一點 */
const STUCK_AFTER = 18_000;

/**
 * 騎腳踏車：首頁點碼頭的出租腳踏車騎本島（/ride/home/），點小帆船出海去別的島。
 * 整個畫面是 3D 場景，上面疊一層操作介面：左上回家、右上時速，下面是岔路的路牌、踩踏板按鈕，
 * 騎回碼頭時問要回家還是再騎一圈。3D 載好之前（和預渲染出來的 HTML）只看得到載入畫面。
 * 只能白天騎（首頁天黑了就不給牽車、不給出海），這裡沒有日夜切換。
 *
 * 兩種玩法：一上岸先選（網址有 ?mode= 或挑戰連結就直接開始）。
 * - 逛島：按住踩踏板，停下來拍照；騎回碼頭就算逛完一圈
 * - 挑戰：吃星星比時間；左右腳輪流踩（A／← 和 D／→，手機是兩顆按鈕），節奏越穩越快
 * 本島兩種都完成過，首頁的小帆船才會出海（rideProgress）。
 *
 * 網址沒有指定島（/ride/，首頁的小帆船連到這裡）就是「出海」：瀏覽器抽一座跟上次不一樣的島，
 * 換成那座島的網址（不留在上一頁的紀錄裡）。抽的時候畫面跟載入中一樣，看起來就是船還在開。
 *
 * 星星挑戰：路上擺著星星，右上角是碼表和吃了幾顆，車子照固定的路線走，只管踩踏板。吃完最後一顆就出成績、自己騎回碼頭，
 * 比最佳紀錄（記在瀏覽器）；可以把成績做成挑戰連結丟給朋友，朋友打開 /ride/<島>/?challenge=…
 * 就開往同一座島，畫面上掛著要打敗的時間。掛好秒數牌，鏡頭會轉到吊飾架看自己那塊。
 *
 * 拍照（逛島）：車子停住時出現 📷，按下去鏡頭換成騎士的眼睛，可以轉一圈、抬頭低頭、拉近拉遠，
 * 但不能移動；想往前騎會先問「結束拍照嗎？」。按快門白光一閃，電腦幫照片打分數、講一句評語
 * （photo-score.ts），照片先放進照片書的底片匣（右上角 📔），想留的當場貼進書裡，拍壞的丟掉。
 *
 * 跟著龍飛（逛島）：點龍、或停車時牠身上的「跟著龍飛」，鏡頭就跟牠去繞島、抓魚，車子在原地等；
 * 空中也可以拍照。「我要下車」一直都在，也可以按 Esc。
 *
 * 換裝（右上角 👕）：選男生女生，帽子、上衣、褲子、鞋子和車子各自挑款式、挑顏色，記在瀏覽器，下次出海還是這一身。
 *
 * 訪客：島上看得到別人騎過的身影（three/ghost-riders.ts）；騎回碼頭問要不要留下自己的（ghost/leave-ghost.ts）。
 * 車子停在碼頭可以進吊飾小舖，拿拍到怪物的照片換吊飾（shop/charm-shop.ts）；有成績就能掛秒數牌（plate/ride-plate.ts）；
 * 換到第 3 個吊飾可以辦島民證（resident/resident-card.ts，還沒開放，網址加 ?resident 先試）。
 *
 * 音效（右上角 🔊）：跳上岸的車鈴、吃星星（一顆比一顆高）、選岔路、快門、明信片收進手帳、吃完全部星星的號角。
 */
@Component({
  selector: 'app-ride',
  imports: [
    ThemeButton,
    Menu,
    Notices,
    RouterLink,
    Ride3d,
    RideModes,
    RideRhythm,
    PhotoCard,
    RideCamera,
    Journal,
    RideGuide,
    MusicButton,
    NowPlaying,
    SfxButton,
    Wardrobe,
    RideWish,
    CharmShop,
    MailboxDoor,
    RackMeter,
    RidePlate,
    ResidentCard,
    StaleNote,
    LeaveGhost,
    DragonBar,
    WalkStick,
    Icon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ride.html',
  styleUrl: './ride.css',
  host: { '(document:keydown)': 'onShortcut($event)' },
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
  /** 晚上騎：跟著首頁的白天／晚上（晚上只能騎本島，小帆船要等白天才出海） */
  protected readonly light = inject(Daylight);
  protected readonly night = this.light.night;
  /** 玩法：挑戰連結一定是挑戰；網址沒指定就等騎的人選（null） */
  protected readonly mode = signal<RideMode | null>(null);
  /** 看過出發前的教學說明了（這一趟頁面裡看一次就好） */
  protected readonly briefed = signal(false);
  /** 相機直的拿（照片 2:3）；不然橫的（3:2） */
  protected readonly tall = signal(false);
  /** 史萊姆大量發生中（進來的時候決定） */
  protected readonly slimeRush: boolean;
  /** 場景上次離開時留著：直接接上，不用載入畫面 */
  protected readonly warm: boolean;
  /** 量每秒幾格（網址 ?fps=1） */
  protected readonly metering: boolean;
  /** 這座島完成過哪幾種玩法（瀏覽器記得）、這次剛把本島逛完（小帆船可以出海了） */
  protected readonly done = signal<RideMode[]>([]);
  protected readonly unlocked = signal(false);
  protected readonly home = computed(() => this.island() === HOME_ISLAND);
  /** 挑戰模式的節奏：下一腳該踩哪隻、連續踩穩了幾下、剛剛打滑了 */
  protected readonly rhythm = signal<Rhythm>({ next: null, combo: 0, slip: false });
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly progress = signal<number | null>(null);
  /** 載入太久沒有動靜：給「重試」 */
  protected readonly stuck = signal(false);
  /** 載不起來的原因（英文的技術訊息，小小一行給回報問題的人抄） */
  protected readonly why = signal('');
  protected readonly phase = signal<RidePhase>('sailing');
  protected readonly fork = signal<Fork | null>(null);
  protected readonly speed = signal(0);
  /** 車子停住了，可以按 📷 */
  protected readonly canPhoto = signal(false);
  /** 小螃蟹：在旁邊可以坐、正在上下車、坐在上面；離很遠是 null */
  protected readonly crab = signal<CrabState | null>(null);
  /** 騎士在腳踏車上（不是去坐小螃蟹）：踩踏板、岔路的按鈕才出來 */
  protected readonly onBike = computed(
    () => this.crab() !== 'busy' && this.crab() !== 'on' && !this.walking() && !this.aloft(),
  );
  /** 正在跟著龍飛 */
  protected readonly aloft = signal(false);
  /** 龍就在附近、但不在畫面裡 */
  protected readonly overhead = signal(false);
  /** 骰子廣場：車停在定點（near）、下車在廣場上走（walking）、走到池邊（pool，可以許願）；離很遠是 null */
  protected readonly plaza = signal<PlazaState | null>(null);
  /** 長椅：can 可以坐、on 坐著 */
  protected readonly seat = signal<'can' | 'on' | null>(null);
  protected readonly walking = computed(
    () => this.plaza() === 'walking' || this.plaza() === 'pool',
  );
  /** 許願池的面板開著 */
  protected readonly wishOpen = signal(false);
  /** 車子停在碼頭、可以進吊飾小舖；小舖、秒數牌的面板開著（同時只會開一個） */
  protected readonly nearShop = signal(false);
  /** 車子停在碼頭：還沒出發，或騎回來停下 */
  protected readonly parked = signal(false);
  protected readonly panel = signal<'shop' | 'plate' | 'rack' | 'card' | null>(null);
  /** 部屋的信箱；車子停在旁邊可以打開 */
  protected readonly mailbox = inject(Mailbox);
  protected readonly nearMail = signal(false);
  /** 島民證開放辦理了沒、證件上的大頭照 */
  protected readonly resident: boolean;
  protected readonly portrait = signal<string | null>(null);
  /** 小舖的吊飾和摳摳在畫面上的哪裡；flatShop 是模型沒載到，改用小圖 */
  protected readonly spots = signal<StallSpots | null>(null);
  protected readonly flatShop = signal(false);
  /** 從首頁點小舖直接過來的，還在等小舖擺好：先不換裝、不選玩法 */
  protected readonly visiting = signal(false);
  /** 摳摳見面第一句說什麼 */
  protected readonly greet = signal<KokoTopic>('enter');
  /** 剛騎完的這一趟（路線＋穿搭）：問騎的人要不要把身影留在島上 */
  protected readonly trip = signal<Ghost | null>(null);
  /** 這座島的最佳紀錄（秒）：有成績才能掛秒數牌 */
  protected readonly bestTime = signal<number | null>(null);
  /** 下車走路怎麼操作的提示：走過、也轉過視角就不用再看了 */
  protected readonly walkHint = signal(true);
  /** 拍照時轉過來自拍 */
  protected readonly selfie = signal(false);
  /** 邊騎邊自拍（逛島）：鏡頭在騎士前面回頭看，車子照樣走 */
  protected readonly rideSelfie = signal(false);
  /** 拍照時想往前騎：正在問要不要結束拍照 */
  protected readonly askLeave = signal(false);
  /** 每拍一張加一，畫面用它重播白光一閃 */
  protected readonly flash = signal(0);
  /** 剛拍的照片和分數（評分卡）；貼了、丟了、收起來就是 null */
  protected readonly shot = signal<Shot | null>(null);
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
  /** 小帆船營業了沒：還沒的話碼頭不給出海的按鈕 */
  protected readonly seaOpen = SEA_OPEN;
  /** 騎士的這一身（伺服器端讀不到瀏覽器的紀錄，就是預設的那一套） */
  protected readonly outfit = signal<Outfit>(outfitMemory.get());
  /** 換裝面板開著：騎士讓出畫面的哪一邊（窄螢幕面板在下面） */
  protected readonly showcase = signal<Showcase | null>(null);
  /** 換裝面板在哪一頁；挑襪子、鞋子時鏡頭蹲低對準腳（不然腳剛好被面板擋住），挑臉時湊近 */
  protected readonly wardrobeTab = signal<WardrobeTab>('who');
  protected readonly showcaseFocus = computed<ShowcaseFocus>(() => {
    const tab = this.wardrobeTab();
    if (tab === 'face') return 'face';
    return tab === 'socks' || tab === 'shoes' ? 'feet' : 'body';
  });
  /** 腳踏車附近有多少海、多少樹（各 0～1，3D 場景量的） */
  protected readonly surroundings = signal({ sea: 0.5, leaves: 0.3 });
  private readonly ambienceMix = computed(() => {
    const { sea, leaves } = this.surroundings();
    return {
      wind: 0.3 + 0.7 * Math.min(1, this.speed() / 25),
      leaves,
      sea,
      birds: this.night() ? 0 : 0.25 + 0.75 * leaves,
    };
  });
  /** 觸控螢幕：提示文字和按鈕不一樣 */
  protected readonly touch = signal(false);

  protected readonly name = computed(() => {
    const island = this.island();
    return island ? this.i18n.t().ride.islands[island] : '';
  });
  private readonly ride = viewChild(Ride3d);
  private readonly photos = inject(Photos);
  private readonly charmCase = inject(CharmCase);
  /** 小舖屋簷下的吊飾：還沒拍到的只掛「？」卡片 */
  protected readonly samples = computed(() =>
    this.charmCase.states(this.photos.all().values(), this.island() ?? HOME_ISLAND),
  );
  private readonly sfx = inject(Sfx);
  private readonly visitors = inject(Visitors);
  private readonly residents = inject(Residents);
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
    this.slimeRush = isSlimeRush(query.get(RUSH_PARAM));
    this.mode.set(this.challenge() ? 'challenge' : parseMode(query.get(MODE_PARAM)));
    this.visiting.set(query.has(SHOP_PARAM) && this.island() === HOME_ISLAND);
    this.metering = query.has('fps');
    this.warm = rideMemory.has(rideMemory.key(this.island() ?? '', this.slimeRush));
    if (this.warm) {
      this.state.set('ready');
      this.phase.set('riding');
    }
    this.resident = residentOpen(query.has(RESIDENT_PARAM));
    if (typeof window !== 'undefined') this.watchLoading(); // 預渲染時不計時
    afterNextRender(() => {
      this.light.start();
      const island = this.island();
      if (island) {
        this.done.set(rideProgress.done(island));
        this.bestTime.set(bestRuns.get(island));
        if (island !== HOME_ISLAND) lastIsland.set(island);
        else this.mailbox.open(query.get(MAILBOX_PARAM));
        this.photos.markVisited(island);
        void this.photos.load().then(() => this.residents.arrive(this.photos.oldest()));
        if (this.resident) void this.residents.refresh();
        return;
      }
      const next = pickIsland(lastIsland.get());
      void router.navigate(['/', this.i18n.lang(), 'ride', next], { replaceUrl: true });
    });
    // 背景音樂跟首頁同一套：從首頁開著音樂出海，換頁也不會斷（晚上騎就放晚上的歌）
    const music = inject(Music);
    effect(() => music.setNight(this.night()));
    // 環境音：照腳踏車附近有多少海、多少樹（3D 場景每零點幾秒告訴我們），騎越快風越大，晚上沒有鳥
    const ambience = inject(Ambience);
    inject(DestroyRef).onDestroy(ambience.start(this.ambienceMix()));
    effect(() => ambience.set(this.ambienceMix()));
    if (typeof matchMedia !== 'undefined') this.touch.set(matchMedia('(pointer: coarse)').matches);
    effect(() => {
      outfitMemory.set(this.outfit());
      this.residents.wear(this.outfit());
    });
    // 換到第一個吊飾，摳摳隔天寄收據來
    effect(() => {
      if (this.mailbox.on() && this.charmCase.count(HOME_ISLAND))
        untracked(() => this.mailbox.did('charm'));
    });
    // 換裝面板開著的時候出發了（例如按 Enter）：面板收起來
    effect(() => {
      if (!this.canDress() && untracked(this.showcase)) this.showcase.set(null);
    });
    // 一上島（腳踏車從船上下來）先換裝，換好了才選逛島或挑戰
    effect(() => {
      if (this.phase() !== 'riding' || !this.canDress() || this.dressed()) return;
      if (this.visiting() || this.panel()) return;
      untracked(() => this.showcase() || this.toggleWardrobe());
    });
  }

  /** 選玩法（或在碼頭換玩法）：新的一趟 */
  protected chooseMode(mode: RideMode): void {
    this.finished.set(false);
    this.result.set(null);
    this.rhythm.set({ next: null, combo: 0, slip: false });
    const again = this.phase() === 'docked';
    this.mode.set(mode);
    if (again) this.ride()?.rideAgain();
  }

  /** 完成一種玩法：記下來；本島兩種都完成了，小帆船就可以出海 */
  private complete(mode: RideMode): void {
    const island = this.island();
    if (!island) return;
    const before = canSail(this.done());
    rideProgress.finish(island, mode);
    this.done.set(rideProgress.done(island));
    // 小帆船還沒營業就不說「可以出海了」
    if (SEA_OPEN && island === HOME_ISLAND && !before && canSail(this.done())) {
      this.unlocked.set(true);
    }
  }

  /** 挑戰模式踩一腳（畫面上的左右腳按鈕） */
  protected stroke(foot: Foot): void {
    this.ride()?.stroke(foot);
  }

  protected closeWardrobe(): void {
    this.dressed.set(true);
    this.showcase.set(null);
    this.wardrobeTab.set('who');
  }

  /**
   * 換裝只在碼頭：出發前（選玩法、看說明、還沒騎出去）、騎完或騎回來停下的時候；離開碼頭就不能換了。
   * 船還在海上、正在拍照、跟著龍飛也不行
   */
  protected readonly canDress = computed(() => {
    if (this.state() !== 'ready') return false;
    const phase = this.phase();
    if (phase === 'docked') return true;
    if (phase === 'sailing' || phase === 'photo') return false;
    return !this.mode() || !this.briefed() || this.parked();
  });

  /** 逛島時停在碼頭：下面那排多一顆衣櫃（其他時候在右上角） */
  protected readonly atPier = computed(
    () =>
      this.canDress() &&
      this.parked() &&
      this.mode() === 'tour' &&
      this.briefed() &&
      this.phase() === 'riding',
  );

  /** 這一趟換過裝了（一上島先換裝，按「換好了」才選逛島或挑戰） */
  private readonly dressed = signal(false);

  protected toggleWardrobe(): void {
    if (this.showcase()) return this.closeWardrobe();
    if (!this.canDress()) return;
    if (this.rideSelfie()) this.toggleRideSelfie();
    this.showcase.set(matchMedia('(max-width: 640px)').matches ? 'bottom' : 'side');
  }

  // ---------------------------------------------------------------- 桌機的快速鍵

  private readonly journal = viewChild(Journal);

  /**
   * 拍照相關的快速鍵（騎車、轉頭、快門、拉近拉遠的按鍵在 ride-scene）：
   * C 停下來拍照；O 在碼頭打開衣櫃（Esc 換好了）；F 坐上小螃蟹、下來；B 打開照片書；V 轉直轉橫；評分卡在的時候 B 貼進照片書、K 先收著、X 丟掉；
   * 拍照時按住空白鍵收起相機直接騎；問「結束拍照嗎？」的時候再按一次 Esc 結束，按其他鍵繼續拍。
   * 這裡比場景早收到按鍵（document 比 window 先），用掉的就不往下傳，免得 Enter 又按了快門
   */
  protected onShortcut(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest('input, textarea, select, dialog')) return;
    // 換裝面板開著：按鍵留給面板，後面的車不要跟著跑
    if (this.showcase()) {
      if (e.code === 'Escape') this.closeWardrobe();
      e.stopPropagation();
      return;
    }
    if (e.repeat && !this.briefing()) return;
    // 拍照時按空白鍵：收起相機直接騎。不攔下來，場景接著收到空白鍵（已經回到騎車）就開始踩
    if (e.code === 'Space' && this.phase() === 'photo') {
      this.leavePhoto();
      return;
    }
    const act = this.shortcut(e.code);
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }

  /** 出發前的說明正開著 */
  private briefing(): boolean {
    const phase = this.phase();
    return !!this.mode() && !this.briefed() && phase !== 'sailing' && phase !== 'docked';
  }

  private shortcut(code: string): (() => void) | null {
    // 出發前的說明還開著：Enter 出發，其他鍵（空白鍵、方向鍵）先不給場景，免得還沒看完車就跑了
    if (this.briefing()) return code === 'Enter' ? () => this.briefed.set(true) : () => {};
    if (this.panel() === 'rack')
      return code === 'Enter' || code === 'Escape' ? () => this.leaveRack() : () => {};
    if (this.wishOpen()) return code === 'Escape' ? () => this.wishOpen.set(false) : () => {};
    if (code === 'KeyR' && this.overhead()) return () => this.followDragon();
    if (code === 'KeyF' && this.plaza()) return () => this.togglePlaza();
    if (code === 'KeyG' && this.nearShop()) return () => this.openShop();
    if (code === 'KeyO' && this.canDress()) return () => this.toggleWardrobe();
    if (code === 'KeyG' && this.nearMail()) return () => this.openMail();
    if (code === 'KeyT' && this.seat()) return () => this.toggleSeat();
    if (code === 'KeyG' && this.plaza() === 'pool') return () => this.openWish();
    if (this.askLeave()) {
      if (code === 'Escape') return () => this.leavePhoto();
      if (!isQuietKey(code)) return () => this.askLeave.set(false);
    }
    if (this.shot() && !this.showcase()) {
      if (code === 'KeyB') return () => this.keepShot(true);
      if (code === 'KeyK') return () => this.keepShot(false);
      if (code === 'KeyX' || code === 'Delete') return () => this.discardShot();
    }
    if (this.aloft() && this.phase() !== 'photo') {
      if (code === 'Escape') return () => this.leaveDragon();
      return code === 'KeyC' ? () => this.enterPhoto() : null;
    }
    if (code === 'KeyV' && this.phase() === 'photo') return () => this.turnCamera();
    if (code === 'KeyE' && this.phase() === 'photo' && !this.aloft())
      return () => this.toggleSelfie();
    if (code === 'KeyE' && this.canRideSelfie()) return () => this.toggleRideSelfie();
    const shutterKey = ['Enter', 'NumpadEnter', 'KeyZ'].includes(code);
    if (shutterKey && this.rideSelfie()) return () => this.rideShutter();
    if (code === 'KeyC' && this.canPhoto() && this.mode() === 'tour' && this.phase() !== 'photo')
      return () => this.enterPhoto();
    if (code === 'KeyF' && (this.crab() === 'near' || this.crab() === 'on'))
      return () => this.toggleCrab();
    if (code === 'KeyB') return () => this.journal()?.show();
    return null;
  }

  // ---------------------------------------------------------------- 拍照

  protected enterPhoto(): void {
    const selfie = this.rideSelfie();
    this.shot.set(null);
    this.selfie.set(false);
    this.rideSelfie.set(false);
    this.ride()?.enterPhoto();
    // 邊騎邊自拍時停下來按 📷：直接接著自拍
    if (selfie) this.toggleSelfie();
  }

  /** 正在逛島、騎在路上（出發了）：可以邊騎邊自拍 */
  protected canRideSelfie(): boolean {
    return (
      this.mode() === 'tour' &&
      this.briefed() &&
      this.phase() === 'riding' &&
      !this.showcase() &&
      this.crab() !== 'busy' &&
      !this.walking() &&
      !this.aloft()
    );
  }

  /** 邊騎邊自拍：鏡頭轉到騎士前面，再按一次轉回後面 */
  protected toggleRideSelfie(): void {
    this.rideSelfie.update((s) => !s && this.canRideSelfie());
    this.ride()?.setRideSelfie(this.rideSelfie());
  }

  // ---------------------------------------------------------------- 跟著龍飛

  protected onAloft(on: boolean): void {
    this.aloft.set(on);
    if (!on) return;
    this.mailbox.did('flight');
    this.sfx.play('choose');
    this.rideSelfie.set(false);
  }

  protected followDragon(): void {
    this.ride()?.followDragon();
  }

  protected leaveDragon(): void {
    this.ride()?.leaveDragon();
  }

  /** 坐上小螃蟹、下來 */
  protected toggleCrab(): void {
    this.sfx.play('choose');
    this.ride()?.toggleCrab();
  }

  /** 場景說小螃蟹怎麼了；上下車的時候自拍會自己結束 */
  /** 下車逛骰子廣場、走回腳踏車 */
  protected togglePlaza(): void {
    this.sfx.play('choose');
    this.wishOpen.set(false);
    this.ride()?.togglePlaza();
  }

  // ---------------------------------------------------------------- 訪客：身影、小舖、秒數牌

  /** 場景好了：去拿別的訪客騎過的身影（拿不到就沒有，不影響騎車） */
  protected onFailed(why: string): void {
    this.why.set(why);
    this.state.set('failed');
  }

  /** 整頁重新載入：卡住的下載、首頁那座島佔的記憶體都會放掉 */
  protected retry(): void {
    location.reload();
  }

  /** 進度每動一下就重新計時，STUCK_AFTER 沒動靜才算卡住 */
  private watchLoading(): void {
    effect((onCleanup) => {
      this.progress();
      this.stuck.set(false);
      if (this.state() !== 'loading') return;
      const timer = setTimeout(() => this.stuck.set(true), STUCK_AFTER);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected async onReady(): Promise<void> {
    this.state.set('ready');
    const island = this.island();
    if (!island) return;
    if (this.home()) void this.showPlates();
    if (this.visiting()) void this.visitShop();
    const ghosts = await this.visitors.ghosts(island);
    if (ghosts.length) this.ride()?.setGhosts(ghosts);
  }

  /** 吊飾架掛上牌子：自己的在最前面（換過牌子再叫一次）。given 是量效能用的假牌子 */
  protected async showPlates(given: readonly Plate[] | null = null): Promise<void> {
    this.ride()?.setPlates(given ?? (await this.visitors.rack(HOME_ISLAND)));
  }

  protected onTrip(route: string | null): void {
    this.trip.set(route ? { route, outfit: this.outfit() } : null);
  }

  protected openShop(greet: KokoTopic = 'enter'): void {
    this.flatShop.set(!this.ride()?.enterShop());
    this.greet.set(greet);
    this.panel.set('shop');
  }

  /** 從首頁直接過來逛小舖：擺好了就站到櫃檯前面，出來才換裝、選玩法 */
  private async visitShop(): Promise<void> {
    await this.ride()?.whenPierOpen();
    this.openShop();
    this.visiting.set(false);
  }

  /** 離開小舖，鏡頭回到車子後面 */
  protected closeShop(): void {
    this.panel.set(null);
    this.ride()?.leaveShop();
  }

  /** 小舖換吊飾時，讓島上的摳摳真的掏出來（演到一半點畫面就跳過） */
  protected readonly stage: CharmStage = {
    say: (away) => this.ride()?.kokoSays(away),
    give: (id, onSound) => this.ride()?.giveCharm(id, onSound) ?? Promise.resolve(),
    skip: () => this.ride()?.skipGive(),
    slip: () => this.ride()?.kokoSlips(),
    peek: (on) => this.ride()?.peekHole(on) ?? false,
  };

  private readonly mailDoor = viewChild(MailboxDoor);

  protected openMail(): void {
    this.sfx.play('choose');
    this.mailDoor()?.show();
  }

  /** 從小舖開的牌子，看完要回小舖 */
  private plateFromShop = false;

  protected openPlate(): void {
    this.finished.set(false);
    this.plateFromShop = this.panel() === 'shop';
    this.panel.set('plate');
  }

  /** 掛好牌子，鏡頭轉到吊飾架看自己那塊 */
  protected closePlate(hung: boolean): void {
    void this.showPlates();
    this.closeShop();
    if (!hung) return;
    if (this.ride()?.admirePlate(true)) this.panel.set('rack');
    else this.leaveRack();
  }

  /** 看完牌子：剛才在小舖就回去，摳摳會講兩句（剛破紀錄講破紀錄的）；不然回到車子後面 */
  protected leaveRack(): void {
    this.ride()?.admirePlate(false);
    this.panel.set(null);
    if (this.plateFromShop) this.openShop(this.result()?.record ? 'record' : 'hang');
  }

  /** 辦島民證、看自己的證 */
  protected openCard(): void {
    this.portrait.set(this.ride()?.portrait() ?? null);
    this.panel.set('card');
  }

  /** 收好證件；剛領的回小舖，摳摳會講一句。從 Google 帳號找回來的，穿搭、紀錄和牌子也換過來 */
  protected closeCard({ issued, restored }: CardClosed): void {
    if (restored) {
      this.outfit.set(outfitMemory.get());
      this.bestTime.set(bestRuns.get(HOME_ISLAND));
    }
    void this.showPlates();
    if (!issued) return this.closeShop();
    this.openShop('issued');
  }

  /** 坐下／起身 */
  protected toggleSeat(): void {
    this.sfx.play('choose');
    this.ride()?.toggleSeat();
  }

  protected onSeat(state: 'can' | 'on' | null): void {
    this.seat.set(state);
  }

  protected onPlaza(state: PlazaState | null): void {
    this.plaza.set(state);
    if (state === 'near' || state === null) this.wishOpen.set(false);
    if (state === 'walking' || state === 'pool') this.rideSelfie.set(false);
  }

  /** 畫面上的搖桿：往哪推就往哪走（照鏡頭的方向），放開停 */
  protected walk({ x, y }: { x: number; y: number }): void {
    this.ride()?.walkInput(x, y);
  }

  protected openWish(): void {
    this.sfx.play('choose');
    this.ride()?.walkInput(0, 0);
    this.wishOpen.set(true);
  }

  protected onCast(e: { roll: number; reveal: () => void }): void {
    this.ride()?.throwDice(e.roll, e.reveal);
  }

  protected onLucky(): void {
    this.ride()?.setSparkle(true);
  }

  protected onCrab(state: CrabState | null): void {
    this.crab.set(state);
    if (state === 'busy') this.rideSelfie.set(false);
    if (state === 'on') this.mailbox.did('crab');
  }

  protected rideShutter(): void {
    this.ride()?.rideShutter();
  }

  /** 自拍：鏡頭轉過來對著自己，再按一次轉回去 */
  protected toggleSelfie(): void {
    this.selfie.update((s) => !s);
    this.ride()?.setSelfie(this.selfie());
  }

  /** 寶箱怪跳出來：喀喀喀 */
  protected onMimic(): void {
    this.sfx.play('chomp');
  }

  /**
   * 拍照時按「往前騎」、Esc 或沒用到的鍵：先問。
   * stray 是按到沒用到的鍵：評分卡開著的時候不問（正在看分數，按錯鍵不要蓋上去）
   */
  protected wantLeave(stray = false): void {
    if (stray && (this.shot() || this.aloft())) return;
    // 在天上收起相機不用問：還在龍旁邊，隨時可以再拿出來
    if (this.aloft()) return this.leavePhoto();
    this.askLeave.set(true);
  }

  protected leavePhoto(): void {
    this.askLeave.set(false);
    this.selfie.set(false);
    this.shot.set(null);
    this.ride()?.leavePhoto();
  }

  protected shutter(): void {
    this.askLeave.set(false);
    this.ride()?.shutter();
  }

  protected zoom(step: number): void {
    this.ride()?.zoom(step);
  }

  /** 相機轉直、轉橫 */
  protected turnCamera(): void {
    this.tall.update((t) => !t);
  }

  /** 按了快門：一閃、打分數、放進底片匣，畫面跳出評分卡 */
  protected async onSnap({ photo, facts }: Snap) {
    const island = this.island();
    if (!island) return;
    this.flash.update((n) => n + 1);
    this.sfx.play('shutter');
    const result = scorePhoto(facts);
    const main = result.main;
    const subject = main && nameOf(main);
    this.mailbox.shot(result.cast);
    this.photos.markFound(island, result.found);
    try {
      const image = await toJpeg(photo);
      const taken = Date.now();
      const saved = await this.photos.add({
        island,
        taken,
        image,
        score: result.score,
        notes: result.notes,
        comment: result.comment,
        subject,
        cast: result.cast,
        stamp: stampOf(result.notes),
        shape: photo.height > photo.width ? 'tall' : 'wide',
      });
      const line = commentLine(
        this.i18n.t().ride,
        this.i18n.lang(),
        result.comment,
        result.cast,
        taken,
      );
      this.shot.set({ photo: saved, result, line });
      this.sfx.play('card');
    } catch (err) {
      console.warn('照片存不下來', err);
    }
  }

  /** 這座島的照片書貼滿了（評分卡的「貼進照片書」按不下去） */
  protected readonly bookFull = computed(() => {
    const island = this.island();
    return !!island && this.photos.full(island);
  });

  /** 評分卡：貼進照片書，或先收在底片匣（書滿了按 B 也只是收著） */
  protected async keepShot(paste: boolean): Promise<void> {
    const shot = this.shot();
    this.shot.set(null);
    if (shot && paste) await this.photos.paste(shot.photo.id);
  }

  protected async discardShot(): Promise<void> {
    const shot = this.shot();
    this.shot.set(null);
    if (shot) await this.photos.discard(shot.photo.id);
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
    this.bestTime.set(bestRuns.get(island));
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
    if (phase !== 'photo') this.askLeave.set(false);
    if (phase !== 'riding') this.rideSelfie.set(false); // 停下來拍照、靠岸：場景那邊也結束了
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
  protected again(): void {
    this.finished.set(false);
    this.unlocked.set(false);
    this.ride()?.rideAgain();
  }

  /** 路牌上的箭頭：往左、往右，差不多直走 */
  protected arrow(turn: number): string {
    if (turn > 0.35) return '←';
    if (turn < -0.35) return '→';
    return '↑';
  }
}

/** 照片存成 JPEG */
function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('照片轉不成 JPEG'))),
      'image/jpeg',
      0.86,
    ),
  );
}
