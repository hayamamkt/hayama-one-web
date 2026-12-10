import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import {
  HATS,
  type Outfit,
  PALETTE,
  PANTS,
  RIDER_IDS,
  type Rider,
  RIDERS,
  riderOf,
} from '../../../core/site/outfit';

/** 一排色票：按一下就換成那個顏色 */
@Component({
  selector: 'app-swatches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="swatches" role="group" [attr.aria-label]="i18n.t().ride.wardrobe.color">
      @for (c of colors(); track c; let i = $index) {
        <button
          type="button"
          class="swatch"
          [style.background]="c"
          [attr.aria-label]="i18n.t().ride.wardrobe.color + ' ' + (i + 1)"
          [attr.aria-pressed]="value() === c"
          (click)="pick.emit(c)"
        ></button>
      }
    </div>
  `,
  styles: `
    .swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .swatch {
      width: 26px;
      height: 26px;
      border: 2px solid rgb(16 35 58 / 0.15);
      border-radius: 50%;
    }
    .swatch[aria-pressed='true'] {
      outline: 3px solid var(--siroll-500);
      outline-offset: 2px;
    }
  `,
})
export class Swatches {
  protected readonly i18n = inject(I18n);
  readonly colors = input.required<readonly string[]>();
  readonly value = input.required<string>();
  readonly pick = output<string>();
}

/**
 * 換裝面板：上面一排選人（一鍵換整套），下面一件一件換：帽子、上衣、褲子、鞋子、車子。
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

  protected readonly riders = RIDER_IDS;
  protected readonly ridersById = RIDERS;
  protected readonly hats = HATS;
  protected readonly pants = PANTS;
  protected readonly palette = PALETTE;
  protected readonly rider = computed(() => riderOf(this.outfit()));

  protected pickRider(id: Rider): void {
    this.outfit.set({ ...RIDERS[id] });
  }

  protected set<K extends keyof Outfit>(key: K, value: Outfit[K]): void {
    this.outfit.update((o) => ({ ...o, [key]: value }));
  }
}
