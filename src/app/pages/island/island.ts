import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { BUILDINGS, Building, BuildingId } from '../../core/site/island';
import { MUSIC_CREDITS } from '../../core/site/music';
import { Journal } from '../../shared/journal/journal';
import { LangSwitch } from '../../shared/lang-switch';
import { IslandArt } from './island-art';
import { IslandEnter } from './island-enter';
import { IslandLoading } from './island-loading';
import { islandMemory } from './island-memory';
import { IslandMinimap } from './island-minimap';
import { Island3d } from './three/island-3d';
import type { IslandMusic, Track } from './music/player';
import type { Anchors, IslandData, View } from './three/island-scene';

/**
 * 首頁：整個畫面只有「葉山的遊戲島」。點建築 → 左下角卡片介紹 → 走進去；點空地取消選取。
 * 3D 島載好之後，換頁再回來會直接接回原本的場景（見 island-memory.ts），不會先閃一下插畫。
 * 給螢幕閱讀器與搜尋引擎的完整連結清單放在 .sr-only 的 nav 裡。
 */
@Component({
  selector: 'app-island',
  imports: [
    RouterLink,
    IslandArt,
    Island3d,
    IslandMinimap,
    IslandEnter,
    IslandLoading,
    LangSwitch,
    Journal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './island.html',
  styleUrl: './island.css',
})
export class IslandPage {
  protected readonly i18n = inject(I18n);
  protected readonly buildings = BUILDINGS;
  protected readonly credits = MUSIC_CREDITS;

  /** 選了哪棟；null 是什麼都沒選，卡片顯示歡迎文字 */
  protected readonly selectedId = signal<BuildingId | null>(islandMemory.selected);
  protected readonly night = signal(islandMemory.night);
  /** 背景音樂：要使用者按了才會響（瀏覽器規定），合成器模組也等到那時才載入 */
  protected readonly music = signal(false);
  /** 正在播的歌：顯示歌名，也是免費方案要求的「Made with …」標註 */
  protected readonly track = signal<Track | null>(null);
  private player: IslandMusic | null = null;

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

  constructor() {
    const seo = inject(Seo);
    effect(() => seo.set({ path: '' }));
    // 記下來，換頁回來時還是同一個樣子
    effect(() => {
      islandMemory.selected = this.selectedId();
      islandMemory.night = this.night();
      islandMemory.anchors = this.anchors();
      islandMemory.view = this.view();
    });
    effect(() => {
      // 先讀 night()：player 還沒建立時也要訂閱到日夜變化
      const night = this.night();
      this.player?.setMood(night);
    });
    inject(DestroyRef).onDestroy(() => this.player?.dispose());
  }

  protected async toggleMusic(): Promise<void> {
    if (this.music()) {
      this.music.set(false);
      this.player?.stop();
      return;
    }
    this.music.set(true);
    if (!this.player) {
      // AudioContext 要在點擊的當下建立，之後才去載入合成器
      const ctx = new AudioContext();
      const { IslandMusic } = await import('./music/player');
      this.player = new IslandMusic(ctx, (track) => this.track.set(track));
    }
    if (this.music()) await this.player.start(this.night());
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
