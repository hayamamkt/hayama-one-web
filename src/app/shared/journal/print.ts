import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Print } from '../../core/site/photos';
import type { Stamp } from '../../core/site/slime-rush';
import { StampMark } from './stamp';

/**
 * 貼在照片書裡的一張照片：白邊、裁成 frame 的形狀、歪 rotate 度。
 * 裁切靠 CSS 做，原始照片不動：object-fit: cover 先裁成框的形狀，
 * x、y（-1～1）同時決定 object-position 和放大的中心點，所以不管有沒有放大，都能挪到照片的任何一邊。
 */
@Component({
  selector: 'app-print',
  imports: [StampMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'print().frame',
    '[style.rotate.deg]': 'print().rotate',
  },
  template: `<div class="crop">
      <img [src]="url()" [alt]="alt()" [style]="place()" draggable="false" />
    </div>
    @if (stamp(); as s) {
      <app-stamp class="stamp" [stamp]="s" [taken]="taken()" />
    }`,
  styles: `
    :host {
      position: relative;
      display: block;
      container-type: inline-size;
      padding: 5%;
      padding-bottom: 9%;
      background: #fff;
      border-radius: 3px;
      box-shadow: 0 4px 14px rgb(0 0 0 / 0.22);
    }
    .crop {
      overflow: hidden;
      aspect-ratio: 3 / 2;
      background: #ddd;
    }
    :host(.square) .crop {
      aspect-ratio: 1;
    }
    :host(.tall) .crop {
      aspect-ratio: 2 / 3;
    }
    /* 印章蓋在右下角，壓到白邊上；大小跟著照片寬度 */
    .stamp {
      position: absolute;
      right: 3%;
      bottom: 2%;
      font-size: 5cqi;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      user-select: none;
    }
  `,
})
export class PrintView {
  readonly url = input.required<string>();
  readonly print = input.required<Print>();
  readonly alt = input('');
  readonly stamp = input<Stamp | null>(null);
  readonly taken = input(0);

  protected readonly place = computed(() => {
    const { x, y, zoom } = this.print();
    const at = `${50 + x * 50}% ${50 + y * 50}%`;
    return { 'object-position': at, 'transform-origin': at, transform: `scale(${zoom})` };
  });
}
