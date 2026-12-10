import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { isRideIsland, lastIsland, pickIsland } from '../../core/site/ride';
import { islandMemory } from '../island/island-memory';
import { Ride3d } from './three/ride-3d';
import type { Fork, RidePhase } from './three/ride-scene';

/**
 * 出海騎車：葉山的島上點小帆船來到這裡。整個畫面是 3D 場景，上面疊一層操作介面：
 * 左上回家、右上日夜與時速、下面是岔路的路牌、踩踏板按鈕，騎回碼頭時問要回家還是再騎一圈。
 * 3D 載好之前（和預渲染出來的 HTML）只看得到載入畫面。
 *
 * 網址沒有指定島（/ride/，首頁的小帆船連到這裡）就是「出海」：瀏覽器抽一座跟上次不一樣的島，
 * 換成那座島的網址（不留在上一頁的紀錄裡）。抽的時候畫面跟載入中一樣，看起來就是船還在開。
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
    inject(ActivatedRoute).paramMap.pipe(
      map((p) => p.get('island')),
      map((s) => (isRideIsland(s) ? s : null)),
    ),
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

  protected readonly name = computed(() => {
    const island = this.island();
    return island ? this.i18n.t().ride.islands[island] : '';
  });
  private readonly ride = viewChild(Ride3d);

  constructor() {
    const seo = inject(Seo);
    const router = inject(Router);
    effect(() => {
      const r = this.i18n.t().ride;
      const island = this.island();
      seo.set({
        path: island ? `ride/${island}` : 'ride',
        title: island ? `${r.title}・${this.name()}` : r.title,
        description: r.description,
      });
    });
    afterNextRender(() => {
      const island = this.island();
      if (island) {
        lastIsland.set(island);
        return;
      }
      const next = pickIsland(lastIsland.get());
      void router.navigate(['/', this.i18n.lang(), 'ride', next], { replaceUrl: true });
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

  /**
   * 選岔路。路牌同時接 pointerdown 和 click：手機上另一根手指按著「踩踏板」時，
   * 瀏覽器不會送出 click（多點觸控），所以手指一碰到路牌就要選；click 留給鍵盤
   */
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
