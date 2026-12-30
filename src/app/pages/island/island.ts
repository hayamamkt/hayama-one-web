import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LatestNews } from '../../core/content/latest-news';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { Daylight, type Hour } from '../../core/site/daylight';
import { BUILDINGS, Building, BuildingId } from '../../core/site/island';
import { noticeDate, taipeiDate } from '../../core/site/notices';
import {
  canSail,
  HOME_ISLAND,
  RIDE_MODES,
  type RideMode,
  rideProgress,
  SEA_OPEN,
} from '../../core/site/ride';
import { DragonBar } from '../../shared/dragon/dragon-bar';
import { Icon } from '../../shared/icon';
import { Journal } from '../../shared/journal/journal';
import { Menu } from '../../shared/menu/menu';
import { NoticeBoard } from '../../shared/notices/notice-board';
import { Notices } from '../../shared/notices/notices';
import { Ambience, type AmbienceMix } from '../../shared/sfx/ambience';
import { SfxButton } from '../../shared/sfx/sfx-button';
import { Music } from '../../shared/music/music';
import { MusicButton } from '../../shared/music/music-button';
import { NowPlaying } from '../../shared/music/now-playing';
import { LangSwitch } from '../../shared/lang-switch';
import { IslandArt } from './island-art';
import { IslandEnter } from './island-enter';
import { IslandLoading } from './island-loading';
import { islandMemory } from './island-memory';
import { IslandMinimap } from './island-minimap';
import { Island3d } from './three/island-3d';
import type { Anchors, IslandData, View } from './three/island-scene';
import { ThemeButton } from '../../shared/theme/theme-button';

/** 公告欄卡片列幾篇 */
const HEADLINES = 3;

/**
 * 首頁：整個畫面只有「葉山的遊戲島」。點建築 → 左下角卡片介紹 → 走進去；點空地取消選取。
 * 3D 島載好之後，換頁再回來會直接接回原本的場景（見 island-memory.ts），不會先閃一下插畫。
 * 給螢幕閱讀器與搜尋引擎的完整連結清單放在 .sr-only 的 nav 裡。
 */
@Component({
  selector: 'app-island',
  imports: [
    ThemeButton,
    SfxButton,
    Menu,
    Notices,
    RouterLink,
    IslandArt,
    Island3d,
    IslandMinimap,
    IslandEnter,
    IslandLoading,
    LangSwitch,
    Journal,
    MusicButton,
    NowPlaying,
    DragonBar,
    Icon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './island.html',
  styleUrl: './island.css',
  host: { '(document:keydown.escape)': 'leaveDragon()' },
})
export class IslandPage {
  protected readonly i18n = inject(I18n);
  protected readonly buildings = BUILDINGS;

  /** 選了哪棟；null 是什麼都沒選，卡片顯示歡迎文字 */
  protected readonly selectedId = signal<BuildingId | null>(islandMemory.selected);
  protected readonly light = inject(Daylight);
  protected readonly night = this.light.night;
  /** 日夜按鈕：訪客的時鐘到了傍晚、清晨，中間多一顆「夕陽」或「日出」 */
  protected readonly hours = computed<Hour[]>(() => {
    const golden = this.light.golden();
    return golden ? ['day', golden, 'night'] : ['day', 'night'];
  });

  /** 本島完成過哪幾種玩法（瀏覽器記得；伺服器端當作都還沒）：兩種都完成了小帆船才出海 */
  protected readonly homeDone = signal<RideMode[]>([]);
  protected readonly sailable = computed(() => canSail(this.homeDone()));
  protected readonly modes = RIDE_MODES;
  /** 小帆船營業了沒：還沒的話卡片寫「即將營業」 */
  protected readonly seaOpen = SEA_OPEN;

  /** 公告欄的卡片直接列最近幾篇最新消息，部落格一有新文章這裡就跟著換 */
  private readonly news = inject(LatestNews);
  protected readonly headlines = computed(() => this.news.posts().slice(0, HEADLINES));
  protected readonly postDate = (iso: string): string => noticeDate(taipeiDate(iso));

  /** 出海中：小帆船正在開走，畫面上的東西先收起來 */
  protected readonly sailing = signal(false);
  /** 跟著龍飛：畫面上只留「我要下車」，其他先收起來 */
  protected readonly aloft = signal(false);
  /** 用名字找，不用 Island3d 這個類別：寫了類別，3D 就會跟首頁包在一起，不會晚點才載 */
  private readonly three = viewChild<Island3d>('three');
  private readonly router = inject(Router);

  /** 3D 島之前已經載好了：直接用 3D，@defer 也馬上載入，不用等瀏覽器閒下來 */
  protected readonly warm = !!islandMemory.data;
  /** 3D 版準備好之後，標籤改用 3D 投影出來的位置（相對整個畫面）；在那之前跟著 SVG 插畫 */
  protected readonly mode = signal<'svg' | '3d' | 'failed'>(this.warm ? '3d' : 'svg');
  protected readonly anchors = signal<Anchors | null>(islandMemory.anchors);
  /** 島的模型下載進度（0～1）；不知道檔案大小時是 null，載入畫面就不顯示百分比 */
  protected readonly progress = signal<number | null>(null);
  /** 小地圖要的：島的形狀（3D 載好才有）、鏡頭正看著哪裡 */
  protected readonly map = signal<IslandData | null>(islandMemory.data);
  protected readonly view = signal<View | null>(islandMemory.view);

  protected readonly selected = computed<Building | null>(
    () => BUILDINGS.find((b) => b.id === this.selectedId()) ?? null,
  );

  /** 底下的卡片蓋住畫面多高（px）：3D 島選到建築時把它放在卡片上面那塊的正中間 */
  protected readonly cover = signal(0);
  private readonly board = inject(NoticeBoard);
  /** 有沒有還沒看過的公告：公告欄標籤上亮「新」 */
  protected readonly hasNews = computed(() => this.board.unseen().length > 0);

  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  constructor() {
    const seo = inject(Seo);
    effect(() => seo.set({ path: '' }));
    // 記下來，換頁回來時還是同一個樣子
    effect(() => {
      islandMemory.selected = this.selectedId();
      islandMemory.anchors = this.anchors();
      islandMemory.view = this.view();
    });
    // 背景音樂跟著日夜換（音樂是全站共用的，離開首頁也繼續播）
    const music = inject(Music);
    effect(() => music.setNight(this.night()));
    // 環境音：從高處看整座島，風、海浪、樹葉都聽得到一點；鳥晚上去睡覺
    const ambience = inject(Ambience);
    inject(DestroyRef).onDestroy(ambience.start(islandMix(this.night())));
    effect(() => ambience.set(islandMix(this.night())));
    afterNextRender(() => this.light.start());
    afterNextRender(() => this.homeDone.set(rideProgress.done(HOME_ISLAND)));
    // 卡片的高度會跟著內容變（換一棟建築、換語言），視窗大小也會變：都重新量
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const card = this.card().nativeElement;
      const measure = () =>
        this.cover.set(Math.max(0, innerHeight - card.getBoundingClientRect().top));
      const observer = new ResizeObserver(measure);
      observer.observe(card);
      addEventListener('resize', measure);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        removeEventListener('resize', measure);
      });
    });
  }

  /**
   * 點了小帆船的「出海」：3D 島收到 depart 讓船開走，開遠了送出 departed 才換到騎車頁
   * （騎車頁的開場是船從外海開進新的島）。沒有 3D 就直接換頁
   */
  protected sail(): void {
    if (!SEA_OPEN || this.sailing() || this.night() || !this.sailable()) return;
    this.sailing.set(true);
    if (this.mode() !== '3d') void this.setOff();
  }

  protected leaveDragon(): void {
    if (this.aloft()) this.three()?.leaveDragon();
  }

  protected async setOff(): Promise<void> {
    await this.router.navigate(['/', this.i18n.lang(), 'ride']);
  }

  protected pinPosition(b: Building): { x: number; y: number } {
    const a = this.mode() === '3d' && this.anchors()?.[b.id];
    if (!a) return b;
    // 鏡頭轉到某些角度時，高的建築會超出畫面；標籤至少留在畫面裡
    return { x: clamp(a.x, 3, 97), y: clamp(a.y, 9, 100) };
  }

  protected onReady(data: IslandData): void {
    this.map.set(data);
    this.mode.set('3d');
  }

  protected select(id: BuildingId | null): void {
    this.selectedId.set(id);
    // 點開公告欄就看到最新文章標題了，「新」徽章可以收起來
    if (id === 'news') this.board.markAllSeen();
  }

  /** 卡片上的左右鍵：手機上標籤收起來時，用它一棟一棟逛；什麼都沒選時從頭（或從尾）開始 */
  protected step(delta: 1 | -1): void {
    const n = BUILDINGS.length;
    const i = BUILDINGS.findIndex((b) => b.id === this.selectedId());
    const next = i < 0 ? (delta > 0 ? 0 : n - 1) : (i + delta + n) % n;
    this.selectedId.set(BUILDINGS[next].id);
  }
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 首頁的環境音：從高處看整座島，四種聲音都聽得到一點 */
function islandMix(night: boolean): AmbienceMix {
  return { wind: 0.45, leaves: 0.4, sea: 0.7, birds: night ? 0 : 0.6 };
}
