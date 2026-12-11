import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import {
  faceImage,
  FRAMES,
  GENDERS,
  HATS,
  LOOK_IDS,
  lookImage,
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
 * 換裝面板：先選男生、女生，再挑一套穿搭（Blender 算的小圖，一整套一起換），最後是帽子和車子。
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
  protected readonly looks = LOOK_IDS;
  protected readonly hats = HATS;
  protected readonly frames = FRAMES;
  protected readonly lookImage = lookImage;
  protected readonly faceImage = faceImage;

  protected set<K extends keyof Outfit>(key: K, value: Outfit[K]): void {
    this.outfit.update((o) => ({ ...o, [key]: value }));
  }
}
