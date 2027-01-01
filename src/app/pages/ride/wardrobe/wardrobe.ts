import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { faceImage, FRAME_COLORS, lookOf, noBottom, type Outfit } from '../../../core/site/outfit';
import {
  extraKit,
  ITEMS,
  LOOKS,
  type Part,
  type Pattern,
  RIDERS,
  type RiderId,
} from '../../../core/site/rider-kit';
import { eyesImage, HAIR_SHEET, hairPosition, mouthImage, patternCss } from '../looks/thumbs';

/** 一排色票：按一下就換成那個顏色（value、pick 都是第幾個）。big 是花布，要大一點才看得清楚 */
@Component({
  selector: 'app-swatches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="swatches" [class.big]="big()" role="group" [attr.aria-label]="label()">
      @for (c of colors(); track $index; let i = $index) {
        <button
          type="button"
          class="swatch"
          [style.background]="c"
          [attr.aria-label]="names()[i] ?? label() + ' ' + (i + 1)"
          [title]="names()[i] ?? ''"
          [attr.aria-pressed]="value() === i"
          (click)="pick.emit(i)"
        ></button>
      }
    </div>
  `,
  styles: `
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .swatch {
      width: 26px;
      height: 26px;
      border: 2px solid rgb(var(--ink-rgb) / 0.3); /* 跟著主題換深淺：深色模式下黑色、淺色模式下白色都看得到邊 */
      border-radius: 50%;
    }
    .big {
      gap: 8px;
    }
    .big .swatch {
      width: 44px;
      height: 44px;
      border-radius: 12px;
    }
    .swatch[aria-pressed='true'] {
      outline: 3px solid var(--siroll-500);
      outline-offset: 2px;
    }
  `,
})
export class Swatches {
  readonly colors = input.required<readonly string[]>();
  readonly names = input<readonly string[]>([]);
  readonly label = input.required<string>();
  readonly big = input(false);
  readonly value = input.required<number>();
  readonly pick = output<number>();
}

/** 分頁：誰來騎（和膚色）、每個部位一頁、車子 */
export type WardrobeTab =
  'who' | 'hair' | 'hat' | 'face' | 'top' | 'bottom' | 'socks' | 'shoes' | 'wear' | 'bike';

/** 一個部位的一排款式，後面可能跟著一排顏色 */
interface Row {
  part: Part;
  /** 這個部位的顏色（例如上衣 → 上衣顏色）；沒有就 null */
  color: Part | null;
  /** 這個部位的花紋；沒有就不放 */
  pattern?: 'top_pattern' | 'bottom_pattern';
}

/**
 * 換裝面板：上面是標題、「換好了」和分頁（兩排，固定不動），下面是那一頁的內容（會捲動）。
 * 第一頁選誰來騎（女孩、男孩、大姊姊、大哥哥，各有一套預設的穿搭）、膚色和身形，
 * 臉那頁挑眼睛、嘴巴和眼鏡，再來每個部位一頁（款式＋顏色＋花紋），最後是車子。顏色固定的那件（例如藍白拖）不放色票。
 * 每按一下 3D 的騎士馬上換上；面板開著的時候，場景會把鏡頭轉到騎士前面。
 */
@Component({
  selector: 'app-wardrobe',
  imports: [NgTemplateOutlet, Swatches],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './wardrobe.html',
  styleUrl: './wardrobe.css',
})
export class Wardrobe {
  protected readonly i18n = inject(I18n);
  readonly outfit = model.required<Outfit>();
  readonly closed = output<void>();

  protected readonly riders = RIDERS;
  protected readonly faceImage = faceImage;
  protected readonly frameColors = FRAME_COLORS;
  /** 膚色、髮色只有顏色，其他是款式（有的後面跟著顏色） */
  protected readonly skin = hexes('skin');
  protected readonly hairColors = hexes('hair_color');
  protected readonly tabs: readonly { id: WardrobeTab; icon: string }[] = [
    { id: 'who', icon: '🙂' },
    { id: 'face', icon: '😊' },
    { id: 'hair', icon: '💇' },
    { id: 'hat', icon: '👒' },
    { id: 'top', icon: '👕' },
    { id: 'bottom', icon: '👖' },
    { id: 'socks', icon: '🧦' },
    { id: 'shoes', icon: '👟' },
    { id: 'wear', icon: '🎒' },
    { id: 'bike', icon: '🚲' },
  ];
  /** 每個部位那一頁：款式，和它的顏色（沒有就 null） */
  protected readonly rows: Readonly<Partial<Record<WardrobeTab, Row>>> = {
    hair: { part: 'hair', color: 'hair_color' },
    hat: { part: 'hat', color: null },
    top: { part: 'top', color: 'top_color', pattern: 'top_pattern' },
    bottom: { part: 'bottom', color: 'bottom_color', pattern: 'bottom_pattern' },
    socks: { part: 'socks', color: null },
    shoes: { part: 'shoes', color: 'shoes_color' },
    wear: { part: 'wear', color: 'wear_color' },
  };
  /** 在看哪一頁（外面拿去決定鏡頭：挑鞋襪時對準腳） */
  readonly tab = model<WardrobeTab>('who');
  /** 穿洋裝就不用挑下身 */
  protected readonly bare = computed(() => noBottom(this.outfit().pick));

  /** 某個部位的顏色色票：第一格「原色」畫成那件衣服本來的顏色（髮色沒有原色，全部照實畫） */
  protected colors(row: Row): readonly string[] {
    if (!row.color) return [];
    const own = ITEMS[row.part][this.outfit().pick[row.part]]?.color;
    return ITEMS[row.color].map((o, i) => `#${(i === 0 && !o.value ? own : o.value) ?? 'ffffff'}`);
  }

  /** 花紋的色塊：畫在這件衣服現在的顏色上 */
  protected patterns(row: Row): readonly string[] {
    const pick = this.outfit().pick;
    const own = ITEMS[row.part][pick[row.part]]?.color;
    const color = (row.color && ITEMS[row.color][pick[row.color]]?.value) || own || 'ffffff';
    return ITEMS[row.pattern!].map((o) => patternCss(o.value as Pattern, color));
  }

  // ---------------------------------------------------------------- 臉

  protected readonly skinColor = computed(() => this.skin[this.outfit().pick.skin]);
  private readonly iris = computed(() => ITEMS.eye_color[this.outfit().pick.eye_color].value);
  /** 眼睛、嘴巴的小圖：跟 3D 的臉同一套畫法 */
  protected readonly eyes = computed(() =>
    ITEMS.eyes.map((o) => eyesImage(o.value, this.iris() || o.color || '3c2a2a')),
  );
  protected readonly mouths = ITEMS.mouth.map((o) => mouthImage(o.value));
  protected readonly glasses: Row = { part: 'glasses', color: 'glasses_color' };
  /** 眼睛的顏色；瞇瞇眼看不到眼珠，就不放 */
  protected readonly irisColors = computed(() => {
    const eyes = ITEMS.eyes[this.outfit().pick.eyes];
    return eyes.fixed ? [] : ITEMS.eye_color.map((o) => `#${o.value || eyes.color}`);
  });

  /** 這件有沒有色票：沒有顏色的部位、顏色固定的那件（光腳、藍白拖、反光背心…）就不放 */
  protected showsColor(row: Row): boolean {
    return !!row.color && !ITEMS[row.part][this.outfit().pick[row.part]]?.fixed;
  }

  /** 「誰來騎」那一頁的身形 */
  protected readonly shapes = ['height', 'build'] as const;
  protected partName(part: Part): string {
    return this.i18n.t().ride.wardrobe.parts[part];
  }
  protected optionNames(part: Part): readonly string[] {
    return this.i18n.t().ride.wardrobe.items[part];
  }
  protected picked(part: Part): number {
    return this.outfit().pick[part];
  }

  /** 髮型的小照片：一大張裡的第幾格 */
  protected readonly hairSheet = HAIR_SHEET;
  protected readonly hairPosition = hairPosition;

  /** 換分頁。那一頁有後來做的款式，就先把模型檔抓下來，等一下按了馬上穿得到 */
  protected open(tab: WardrobeTab): void {
    this.tab.set(tab);
    const part = this.rows[tab]?.part;
    if (!part || !ITEMS[part].some((o) => o.extra)) return;
    const file = extraKit(LOOKS[this.outfit().rider].model);
    if (fetched.has(file)) return;
    fetched.add(file);
    fetch(file)
      .then((r) => r.arrayBuffer())
      .catch(() => fetched.delete(file));
  }

  protected choose(rider: RiderId): void {
    if (rider !== this.outfit().rider) this.outfit.update((o) => lookOf(rider, o));
  }

  protected set(part: Part, n: number): void {
    this.outfit.update((o) => ({ ...o, pick: { ...o.pick, [part]: n } }));
  }

  protected setBike<K extends 'frame' | 'basket'>(key: K, value: Outfit[K]): void {
    this.outfit.update((o) => ({ ...o, [key]: value }));
  }
}

/** 先抓過的模型檔 */
const fetched = new Set<string>();

const hexes = (part: Part): readonly string[] => ITEMS[part].map((o) => `#${o.value}`);
