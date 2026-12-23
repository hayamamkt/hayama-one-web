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
import { ITEMS, type Part, RIDERS, type RiderId } from '../../../core/site/rider-kit';

/** 一排色票：按一下就換成那個顏色（value、pick 都是第幾個） */
@Component({
  selector: 'app-swatches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="swatches" role="group" [attr.aria-label]="label()">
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
  readonly value = input.required<number>();
  readonly pick = output<number>();
}

/** 分頁：誰來騎（和膚色）、頭、衣服、鞋襪、車子 */
export type WardrobeTab = 'who' | 'head' | 'clothes' | 'feet' | 'bike';

/** 一個部位的一排款式，後面可能跟著一排顏色 */
interface Row {
  part: Part;
  /** 這個部位的顏色（例如上衣 → 上衣顏色）；沒有就 null */
  color: Part | null;
}

/**
 * 換裝面板：上面是標題和「換好了」（固定不動），下面分成五頁：
 * 誰來騎（女孩、男孩、大姊姊、大哥哥，各有一套預設的穿搭）和膚色、頭（髮型、頭上、臉上）、
 * 衣服（上衣、下身、身上的小東西）、鞋襪、車子。只有分頁的內容會捲動。
 * 每按一下 3D 的騎士馬上換上；面板開著的時候，場景會把鏡頭轉到騎士前面。
 */
@Component({
  selector: 'app-wardrobe',
  imports: [Swatches],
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
    { id: 'head', icon: '💇' },
    { id: 'clothes', icon: '👕' },
    { id: 'feet', icon: '👟' },
    { id: 'bike', icon: '🚲' },
  ];
  /** 每一頁有哪幾排款式（「誰來騎」和「車子」那兩頁是另外排的） */
  protected readonly rows: Readonly<Record<WardrobeTab, readonly Row[]>> = {
    who: [],
    head: [
      { part: 'hair', color: 'hair_color' },
      { part: 'hat', color: null },
      { part: 'glasses', color: null },
    ],
    clothes: [
      { part: 'top', color: 'top_color' },
      { part: 'bottom', color: 'bottom_color' },
      { part: 'wear', color: null },
    ],
    feet: [
      { part: 'socks', color: null },
      { part: 'shoes', color: 'shoes_color' },
    ],
    bike: [],
  };
  protected readonly tab = signal<WardrobeTab>('who');
  /** 穿洋裝就不用挑下身 */
  protected readonly bare = computed(() => noBottom(this.outfit().pick));

  /** 某個部位的顏色色票：第一格「原色」畫成那件衣服本來的顏色（髮色沒有原色，全部照實畫） */
  protected colors(row: Row): readonly string[] {
    if (!row.color) return [];
    const own = ITEMS[row.part][this.outfit().pick[row.part]]?.color;
    return ITEMS[row.color].map((o, i) => `#${(i === 0 && !o.value ? own : o.value) ?? 'ffffff'}`);
  }

  /** 這一排要不要顯示：下身穿洋裝時藏起來；光腳就不用挑鞋子的顏色 */
  protected shows(row: Row): boolean {
    return row.part !== 'bottom' || !this.bare();
  }

  protected showsColor(row: Row): boolean {
    if (!row.color) return false;
    return row.part !== 'shoes' || this.outfit().pick.shoes !== 0;
  }

  protected options(part: Part): readonly number[] {
    return ITEMS[part].map((_, i) => i);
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

const hexes = (part: Part): readonly string[] => ITEMS[part].map((o) => `#${o.value}`);
