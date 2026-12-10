import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { type RideIsland } from '../../core/site/ride';
import { islandMemory } from '../island/island-memory';
import { Ride3d } from './three/ride-3d';
import type { Fork, RidePhase } from './three/ride-scene';

/**
 * 出海騎車：葉山的島上點小帆船來到這裡。整個畫面是 3D 場景，上面疊一層操作介面：
 * 左上回家、右上日夜與時速、下面是岔路的路牌、踩踏板按鈕，騎回碼頭時問要回家還是再騎一圈。
 * 3D 載好之前（和預渲染出來的 HTML）只看得到載入畫面。
 */
@Component({
  selector: 'app-ride',
  imports: [RouterLink, Ride3d],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ride.html',
  styleUrl: './ride.css',
})
export class RidePage {
  protected readonly i18n = inject(I18n);
  protected readonly island = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('island') as RideIsland)),
    { requireSync: true },
  );

  /** 日夜跟著首頁的島（在這裡切換也會帶回去） */
  protected readonly night = signal(islandMemory.night);
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly progress = signal<number | null>(null);
  protected readonly phase = signal<RidePhase>('sailing');
  protected readonly fork = signal<Fork | null>(null);
  protected readonly speed = signal(0);
  /** 觸控螢幕：提示文字和按鈕不一樣 */
  protected readonly touch = signal(false);

  protected readonly name = computed(() => this.i18n.t().ride.islands[this.island()]);
  private readonly ride = viewChild(Ride3d);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const r = this.i18n.t().ride;
      seo.set({
        path: `ride/${this.island()}`,
        title: `${r.title}・${this.name()}`,
        description: r.description,
      });
    });
    effect(() => (islandMemory.night = this.night()));
    if (typeof matchMedia !== 'undefined') this.touch.set(matchMedia('(pointer: coarse)').matches);
  }

  protected pedal(on: boolean): void {
    this.ride()?.setPedal(on);
  }

  protected brake(on: boolean): void {
    this.ride()?.setBrake(on);
  }

  protected choose(index: number): void {
    this.ride()?.choose(index);
  }

  protected skip(): void {
    this.ride()?.skipIntro();
  }

  protected again(): void {
    this.ride()?.rideAgain();
  }

  /** 路牌上的箭頭：往左、往右，差不多直走 */
  protected arrow(turn: number): string {
    if (turn > 0.35) return '←';
    if (turn < -0.35) return '→';
    return '↑';
  }
}
