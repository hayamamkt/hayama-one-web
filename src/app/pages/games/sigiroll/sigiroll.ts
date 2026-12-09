import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NewsSummary } from '../../../core/content/news';
import { I18n } from '../../../core/i18n/i18n';
import { Seo } from '../../../core/seo/seo';
import { GAMES } from '../../../core/site/games';
import { PageShell } from '../../../shared/page-shell';

type ZoneId = 'farm' | 'forest' | 'stone' | 'hedge' | 'goblin' | 'slime' | 'grave' | 'tower';

interface Zone {
  id: ZoneId;
  x: number;
  y: number;
}

/** 關卡地圖上的節點：座標是 1440×640 的 public/art/sigiroll-map.svg 上的像素，轉成百分比 */
const ZONES: Zone[] = (<Zone[]>[
  { id: 'farm', x: 320, y: 455 },
  { id: 'forest', x: 450, y: 285 },
  { id: 'goblin', x: 560, y: 460 },
  { id: 'stone', x: 700, y: 215 },
  { id: 'hedge', x: 910, y: 250 },
  { id: 'slime', x: 930, y: 440 },
  { id: 'grave', x: 1110, y: 330 },
  { id: 'tower', x: 1150, y: 250 },
]).map((z) => ({ ...z, x: +(z.x / 14.4).toFixed(2), y: +(z.y / 6.4).toFixed(2) }));

/** 七種材質的代表色（設計 token） */
const MATERIAL_COLORS = [
  '#A0703F',
  '#8A8F94',
  '#5B6B7A',
  '#E9DFC7',
  '#3FC6D9',
  '#E2B33C',
  '#2A1F3D',
];

@Component({
  selector: 'app-sigiroll',
  imports: [RouterLink, PageShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sigiroll.html',
  styleUrl: './sigiroll.css',
})
export class SigirollPage {
  /** 由 newsIndexResolver 提供，這頁只取希戟羅的開發日誌 */
  readonly news = input.required<NewsSummary[]>();

  protected readonly i18n = inject(I18n);
  protected readonly game = GAMES['sigiroll-chronicles'];
  protected readonly zones = ZONES;
  protected readonly zoneId = signal<ZoneId>('farm');
  protected readonly zone = computed(() => this.i18n.t().sigiroll.zones[this.zoneId()]);
  protected readonly materials = computed(() =>
    this.i18n.t().sigiroll.materials.map((name, i) => ({ name, color: MATERIAL_COLORS[i] })),
  );
  protected readonly devlogs = computed(() =>
    this.news()
      .filter((n) => n.game === this.game.slug)
      .slice(0, 3),
  );

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const s = this.i18n.t().sigiroll;
      seo.set({ path: `games/${this.game.slug}`, title: s.title, description: s.intro });
    });
  }
}
