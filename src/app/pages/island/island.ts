import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { BUILDINGS, Building, BuildingId, DEFAULT_BUILDING } from '../../core/site/island';
import { LangSwitch } from '../../shared/lang-switch';
import { IslandArt } from './island-art';

/**
 * 首頁：整個畫面只有「葉山的遊戲島」。點建築 → 右下角卡片介紹 → 走進去。
 * 給螢幕閱讀器與搜尋引擎的完整連結清單放在 .sr-only 的 nav 裡。
 */
@Component({
  selector: 'app-island',
  imports: [RouterLink, IslandArt, LangSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './island.html',
  styleUrl: './island.css',
})
export class IslandPage {
  protected readonly i18n = inject(I18n);
  protected readonly buildings = BUILDINGS;

  protected readonly selectedId = signal<BuildingId>(DEFAULT_BUILDING);
  protected readonly night = signal(false);

  protected readonly selected = computed<Building>(() =>
    BUILDINGS.find((b) => b.id === this.selectedId())!,
  );
  protected readonly copy = computed(() => this.i18n.t().island.buildings[this.selectedId()]);

  constructor() {
    const seo = inject(Seo);
    effect(() => seo.set({ path: '' }));
  }

  protected select(id: BuildingId): void {
    this.selectedId.set(id);
  }

  /** 卡片上的左右鍵：手機上標籤收起來時，用它一棟一棟逛 */
  protected step(delta: 1 | -1): void {
    const i = BUILDINGS.findIndex((b) => b.id === this.selectedId());
    this.selectedId.set(BUILDINGS[(i + delta + BUILDINGS.length) % BUILDINGS.length].id);
  }
}
