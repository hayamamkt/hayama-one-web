import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import {
  faceImage,
  GENDERS,
  HATS,
  PALETTE,
  PANTS,
  TOPS,
  type Outfit,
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
  protected readonly i18n = inject(I18n);
  readonly colors = input.required<readonly string[]>();
  readonly value = input.required<string>();
  readonly pick = output<string>();
}

/**
 * 換裝面板：先選男生、女生，再一件一件挑帽子、上衣、褲子的款式和顏色、鞋子的顏色，最後是車子。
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

  protected readonly genders = GENDERS;
  protected readonly hats = HATS;
  protected readonly tops = TOPS;
  protected readonly pants = PANTS;
  protected readonly palette = PALETTE;
  protected readonly faceImage = faceImage;

  protected set<K extends keyof Outfit>(key: K, value: Outfit[K]): void {
    this.outfit.update((o) => ({ ...o, [key]: value }));
  }
}
