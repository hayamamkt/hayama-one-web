import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';

/**
 * 3D 島載好之前的載入畫面：一隻史萊姆在原地拚命跑，地上的線往後退，看起來像在趕路。
 * 純 SVG + CSS，不用等 three.js，頁面一打開就看得到。
 *
 * 外面加上 .done 就淡出（3D 島準備好、或 WebGL 失敗改用插畫時）。
 * 沒有 JavaScript 或等太久時，20 秒後自己淡出，讓底下的插畫版露出來，不會永遠擋著。
 */
@Component({
  selector: 'app-island-loading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', '[attr.aria-busy]': 'true' },
  template: `
    <svg class="scene" viewBox="0 0 240 150" aria-hidden="true">
      <!-- 往後退的地面 -->
      <g class="ground">
        <line x1="-40" y1="128" x2="280" y2="128" />
      </g>
      <!-- 身後的速度線 -->
      <g class="speed">
        <line x1="22" y1="78" x2="52" y2="78" />
        <line x1="12" y1="96" x2="48" y2="96" />
        <line x1="28" y1="112" x2="50" y2="112" />
      </g>
      <g class="hop">
        <g class="squash">
          <ellipse class="shadow" cx="122" cy="128" rx="44" ry="6" />
          <!-- 果凍外皮 -->
          <path
            class="body"
            d="M70 124 C62 124 60 116 62 106 C68 70 92 48 122 48 C152 48 176 70 182 106 C184 116 182 124 174 124 Z"
          />
          <!-- 透出來的核心 -->
          <circle class="core" cx="128" cy="98" r="15" />
          <ellipse class="shine" cx="98" cy="68" rx="11" ry="7" transform="rotate(-30 98 68)" />
          <!-- 很拚的表情：咬牙的眼睛、嘴巴 -->
          <path class="eye" d="M128 78 l10 5 l-10 5" />
          <path class="eye" d="M162 78 l-10 5 l10 5" />
          <path class="mouth" d="M138 98 q7 -5 14 0" />
        </g>
      </g>
      <!-- 甩出去的汗 -->
      <path class="sweat" d="M92 56 q-6 8 0 12 q6 -4 0 -12 Z" />
    </svg>
    <p class="text">
      {{ i18n.t().island.loading }}
      @if (percent(); as p) {
        <span class="percent">{{ p }}%</span>
      }
    </p>
    <div class="bar" aria-hidden="true">
      <i [style.width.%]="percent() ?? 0" [class.unknown]="percent() === null"></i>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 50;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 14px;
      background:
        radial-gradient(circle at 50% 55%, rgb(255 255 255 / 0.18), transparent 60%), var(--sea);
      color: #fff;
      transition:
        opacity 0.6s,
        visibility 0s 0.6s;
      animation: give-up 0.6s 20s forwards;
    }
    :host(.done) {
      opacity: 0;
      visibility: hidden;
    }
    :host(.done) * {
      animation-play-state: paused;
    }
    @keyframes give-up {
      to {
        opacity: 0;
        visibility: hidden;
      }
    }

    .scene {
      width: min(320px, 70vw);
      overflow: visible;
    }
    .ground line {
      stroke: rgb(255 255 255 / 0.55);
      stroke-width: 4;
      stroke-linecap: round;
      stroke-dasharray: 26 18;
      animation: run 0.45s linear infinite;
    }
    @keyframes run {
      to {
        stroke-dashoffset: 44;
      }
    }
    .speed line {
      stroke: rgb(255 255 255 / 0.7);
      stroke-width: 3.5;
      stroke-linecap: round;
      animation: whoosh 0.45s linear infinite;
    }
    .speed line:nth-child(2) {
      animation-delay: -0.15s;
    }
    .speed line:nth-child(3) {
      animation-delay: -0.3s;
    }
    @keyframes whoosh {
      from {
        transform: translateX(14px);
        opacity: 0;
      }
      40% {
        opacity: 1;
      }
      to {
        transform: translateX(-22px);
        opacity: 0;
      }
    }

    /* 一蹦一蹦：起跳前壓扁、空中拉長、落地再壓扁 */
    .hop {
      animation: hop 0.45s ease-in-out infinite;
    }
    @keyframes hop {
      0%,
      100% {
        transform: translateY(0);
      }
      50% {
        transform: translateY(-16px);
      }
    }
    .squash {
      transform-origin: 122px 124px;
      animation: squash 0.45s ease-in-out infinite;
    }
    @keyframes squash {
      0%,
      100% {
        transform: scale(1.1, 0.88);
      }
      50% {
        transform: scale(0.94, 1.08) rotate(-4deg);
      }
    }
    .shadow {
      fill: rgb(16 35 58 / 0.25);
    }
    .body {
      fill: rgb(150 222 255 / 0.85);
      stroke: #2d79b8;
      stroke-width: 3;
    }
    .core {
      fill: #3d86d6;
      opacity: 0.75;
    }
    .shine {
      fill: rgb(255 255 255 / 0.8);
    }
    .eye,
    .mouth {
      fill: none;
      stroke: #17304d;
      stroke-width: 3.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .sweat {
      fill: #e6f7ff;
      stroke: #2d79b8;
      stroke-width: 1.5;
      animation: sweat 0.9s ease-out infinite;
    }
    @keyframes sweat {
      from {
        transform: translate(0, 0);
        opacity: 1;
      }
      to {
        transform: translate(-26px, -14px);
        opacity: 0;
      }
    }

    .text {
      margin: 0;
      font-weight: 800;
      font-size: 16px;
      text-shadow: 0 2px 8px rgb(16 35 58 / 0.35);
    }
    .percent {
      margin-left: 6px;
      font-family: var(--font-latin);
    }
    .bar {
      width: min(240px, 60vw);
      height: 8px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.25);
      overflow: hidden;
    }
    .bar i {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #fff;
      transition: width 0.3s;
    }
    /* 不知道檔案多大：改成來回跑的一小段 */
    .bar i.unknown {
      width: 35% !important;
      animation: shuttle 1.2s ease-in-out infinite alternate;
    }
    @keyframes shuttle {
      from {
        transform: translateX(-100%);
      }
      to {
        transform: translateX(285%);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      :host *,
      :host *::before {
        animation: none !important;
      }
      .bar i.unknown {
        width: 100% !important;
        opacity: 0.6;
      }
    }
  `,
})
export class IslandLoading {
  protected readonly i18n = inject(I18n);
  /** 0～1；null 是不知道檔案大小 */
  readonly progress = input<number | null>(null);

  protected readonly percent = computed(() => {
    const p = this.progress();
    return p === null ? null : Math.round(Math.min(1, Math.max(0, p)) * 100);
  });
}
