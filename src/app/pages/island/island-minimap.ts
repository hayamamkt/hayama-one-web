import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BUILDINGS, type BuildingId } from '../../core/site/island';
import type { IslandData, View } from './three/island-scene';

type XZ = [number, number];

interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const toPoints = (pts: XZ[]) => pts.map(([x, z]) => `${x},${z}`).join(' ');

/** 沙灘有多寬（跟 Blender 腳本裡草地開始的距離一致；島放大後乘上 data.scale） */
const BEACH = 2.2;
/** 原本那座小島海岸最遠的 x：線條、圓點照這個大小設計，島放大了就跟著變粗 */
const BASE_REACH = 18.2;
/** 島到邊框留多少空（跟線條一樣，照島的大小放大） */
const MARGIN = 1.8;
/** 視角扇形：從正在看的那一點往前，一半寬 3、往前 7.3 */
const EYE = { side: 3, edge: 6.6, tip: 7.3 };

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
    <svg [attr.viewBox]="viewBox()" aria-hidden="true">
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
          <path [attr.d]="fan" />
          <circle r="1" />
        </g>
      }

      @for (b of dots(); track b.id) {
        <circle
          class="dot"
          [class.on]="b.id === selected()"
          [attr.cx]="b.x"
          [attr.cy]="b.z"
          [attr.r]="(b.id === selected() ? 1.8 : 1.3) * k"
          (click)="pick.emit(b.id)"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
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

  protected readonly fan = `M0 0 L${-EYE.side} ${-EYE.edge} A${EYE.tip} ${EYE.tip} 0 0 1 ${EYE.side} ${-EYE.edge} Z`;

  /** 島比原本那座小島大幾倍 */
  protected readonly reach = computed(() =>
    Math.max(1, Math.max(...this.data().outline.map(([x]) => Math.abs(x))) / BASE_REACH),
  );

  /** 整張圖的範圍：海岸、流進海裡的河、每棟建築（小帆船在海上）都包進來 */
  private readonly bounds = computed((): Bounds => {
    const d = this.data();
    const all = [...d.outline, ...d.river, ...this.dots().map(({ x, z }): XZ => [x, z])];
    const xs = all.map(([x]) => x);
    const zs = all.map(([, z]) => z);
    const pad = MARGIN * this.reach();
    return {
      left: Math.min(...xs) - pad,
      right: Math.max(...xs) + pad,
      top: Math.min(...zs) - pad,
      bottom: Math.max(...zs) + pad,
    };
  });
  protected readonly viewBox = computed(() => {
    const { left, right, top, bottom } = this.bounds();
    return `${left} ${top} ${right - left} ${bottom - top}`;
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

  /** 鏡頭的扇形：預設朝上（-z），依 heading 轉。看向島外、快要超出邊框時，整個往裡面挪 */
  protected eye(v: View): string {
    const turn = Math.PI - v.heading;
    const k = this.reach();
    const corners = [
      [0, 0],
      [-EYE.side, -EYE.edge],
      [0, -EYE.tip],
      [EYE.side, -EYE.edge],
    ].map(([x, z]): XZ => [
      v.x + (x * Math.cos(turn) - z * Math.sin(turn)) * k,
      v.z + (x * Math.sin(turn) + z * Math.cos(turn)) * k,
    ]);
    const { left, right, top, bottom } = this.bounds();
    const x =
      v.x +
      inward(
        corners.map((c) => c[0]),
        left,
        right,
      );
    const z =
      v.z +
      inward(
        corners.map((c) => c[1]),
        top,
        bottom,
      );
    return `translate(${x} ${z}) rotate(${(turn * 180) / Math.PI})`;
  }
}

/** 要挪多少，才會全部落在 min～max 之間 */
function inward(values: number[], min: number, max: number): number {
  return Math.max(0, min - Math.min(...values)) + Math.min(0, max - Math.max(...values));
}
