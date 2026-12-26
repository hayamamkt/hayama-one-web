import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BUILDINGS, type BuildingId } from '../../core/site/island';
import type { IslandData, View } from './three/island-scene';

type XZ = [number, number];

const toPoints = (pts: XZ[]) => pts.map(([x, z]) => `${x},${z}`).join(' ');

/** 沙灘有多寬（跟 Blender 腳本裡草地開始的距離一致；島放大後乘上 data.scale） */
const BEACH = 2.2;
/** 原本那座小島海岸最遠的 x：小地圖照這個大小設計（viewBox），島放大了就整張縮回來 */
const BASE_REACH = 18.2;

/**
 * 3D 島的小地圖：俯視的島形、小路、建築圓點，加上鏡頭正看著哪裡。
 * 點圓點等於點建築。純裝飾給滑鼠用，鍵盤與螢幕閱讀器走標籤按鈕和隱藏的連結清單。
 */
@Component({
  selector: 'app-island-minimap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let d = data();
    @let k = reach();
    <svg viewBox="-19 -16 38 31" aria-hidden="true">
      <g [attr.transform]="'scale(' + 1 / k + ') translate(0 ' + shift() + ')'">
        <polygon class="sand" [attr.points]="shape().sand" />
        <clipPath id="minimap-grass">
          <polygon [attr.points]="shape().grass" />
        </clipPath>
        <polygon class="grass" [attr.points]="shape().grass" />
        <polygon class="mountain" clip-path="url(#minimap-grass)" [attr.points]="shape().mountain" />
        <polyline class="river" [attr.points]="shape().river" [attr.stroke-width]="1.6 * k" />
        @for (p of shape().paths; track $index) {
          <polyline class="path" [attr.points]="p" [attr.stroke-width]="1.1 * k" />
        }
        <circle class="plaza" [attr.cx]="d.plaza.x" [attr.cy]="d.plaza.z" [attr.r]="d.plaza.r" />

        @let v = view();
        @if (v) {
          <g class="eye" [attr.transform]="eye(v) + ' scale(' + k + ')'">
            <path d="M0 0 L-3.6 -8 A8.8 8.8 0 0 1 3.6 -8 Z" />
            <circle r="1" />
          </g>
        }

        @for (b of dots(); track b.id) {
          <circle
            class="dot"
            [class.on]="b.id === selected()"
            [attr.cx]="b.x"
            [attr.cy]="b.z"
            [attr.r]="(b.id === selected() ? 2 : 1.5) * k"
            (click)="pick.emit(b.id)"
          />
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      overflow: visible;
    }
    .sand {
      fill: #f3e2b3;
    }
    .grass {
      fill: #8fca78;
    }
    .mountain {
      fill: #a7b09c;
      stroke: #7e8a82;
      stroke-width: 0.5;
    }
    .river {
      fill: none;
      stroke: #6fc3e6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .path {
      fill: none;
      stroke: #ecd3a1;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .plaza {
      fill: #d9a074;
    }
    .eye path {
      fill: rgb(255 255 255 / 0.45);
    }
    .eye circle {
      fill: #fff;
    }
    .dot {
      fill: #1b2733;
      stroke: #fff;
      stroke-width: 0.5;
      cursor: pointer;
      transition: r 0.2s;
    }
    .dot.on {
      fill: var(--siroll-500);
    }
  `,
})
export class IslandMinimap {
  readonly data = input.required<IslandData>();
  readonly view = input<View | null>(null);
  readonly selected = input<BuildingId | null>(null);
  readonly pick = output<BuildingId>();

  /** 島比原本那座小島大幾倍：整張圖縮回原本的大小，線條、圓點跟著放大回來 */
  protected readonly reach = computed(() =>
    Math.max(1, Math.max(...this.data().outline.map(([x]) => Math.abs(x))) / BASE_REACH),
  );
  /** 放大的島不是正中間：往下挪，讓南北的中心對齊原本的中心 */
  protected readonly shift = computed(() => {
    const zs = this.data().outline.map(([, z]) => z);
    const mid = (Math.min(...zs) + Math.max(...zs)) / 2;
    return this.reach() > 1 ? -mid - 1.95 * this.reach() : 0;
  });

  protected readonly shape = computed(() => {
    const d = this.data();
    const beach = BEACH * (d.scale ?? 1);
    // 草地：海岸線往內縮一個沙灘的寬度（島大致是圓的，往中心縮就夠準）
    const grass = d.outline.map(([x, z]): XZ => {
      const k = Math.max(0, 1 - beach / Math.hypot(x, z));
      return [x * k, z * k];
    });
    return {
      sand: toPoints(d.outline),
      grass: toPoints(grass),
      mountain: toPoints(d.mountain),
      river: toPoints(d.river),
      paths: d.paths.map(toPoints),
    };
  });

  protected readonly dots = computed(() => {
    const d = this.data();
    return BUILDINGS.map((b) => ({ id: b.id, ...d.buildings[b.id] }));
  });

  /** 鏡頭的扇形：預設朝上（-z），依 heading 轉 */
  protected eye(v: View): string {
    const deg = 180 - (v.heading * 180) / Math.PI;
    return `translate(${v.x} ${v.z}) rotate(${deg})`;
  }
}
