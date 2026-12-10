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
import { postcardKey, Postcards } from '../../core/site/postcards';
import {
  isRideIsland,
  lastIsland,
  pickIsland,
  RIDE_SPOTS,
  RIDE_STAMPS,
  type RideSpot,
} from '../../core/site/ride';
import { Journal } from '../../shared/journal/journal';
import { islandMemory } from '../island/island-memory';
import { composePostcard } from './postcard';
import { Ride3d } from './three/ride-3d';
import type { Fork, RidePhase } from './three/ride-scene';

/**
 * 出海騎車：葉山的島上點小帆船來到這裡。整個畫面是 3D 場景，上面疊一層操作介面：
 * 左上回家、右上日夜與時速、下面是岔路的路牌、踩踏板按鈕，騎回碼頭時問要回家還是再騎一圈。
 * 3D 載好之前（和預渲染出來的 HTML）只看得到載入畫面。
 *
 * 網址沒有指定島（/ride/，首頁的小帆船連到這裡）就是「出海」：瀏覽器抽一座跟上次不一樣的島，
 * 換成那座島的網址（不留在上一頁的紀錄裡）。抽的時候畫面跟載入中一樣，看起來就是船還在開。
 *
 * 騎到打卡點：畫面白光一閃，場景拍下來的照片合成明信片，收進旅行手帳（右上角 📔），左下角跳出一張小明信片。
 */
@Component({
  selector: 'app-ride',
  imports: [RouterLink, Ride3d, Journal],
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
  /** 每拍一張加一，畫面用它重播白光一閃 */
  protected readonly flash = signal(0);
  /** 剛拍到的明信片（左下角秀幾秒） */
  protected readonly snapped = signal<{ url: string; spot: RideSpot; retake: boolean } | null>(
    null,
  );
  /** 觸控螢幕：提示文字和按鈕不一樣 */
  protected readonly touch = signal(false);

  protected readonly name = computed(() => {
    const island = this.island();
    return island ? this.i18n.t().ride.islands[island] : '';
  });
  private readonly ride = viewChild(Ride3d);
  private readonly postcards = inject(Postcards);
  private snapTimer: ReturnType<typeof setTimeout> | undefined;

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
        this.postcards.markVisited(island);
        void this.postcards.load();
        return;
      }
      const next = pickIsland(lastIsland.get());
      void router.navigate(['/', this.i18n.lang(), 'ride', next], { replaceUrl: true });
    });
    effect(() => (islandMemory.night = this.night()));
    if (typeof matchMedia !== 'undefined') this.touch.set(matchMedia('(pointer: coarse)').matches);
  }

  /** 騎到打卡點：一閃、合成明信片、收進手帳 */
  protected async onSnap({ spot, photo }: { spot: string; photo: HTMLCanvasElement }) {
    const island = this.island();
    if (!island || !(RIDE_SPOTS[island] as readonly string[]).includes(spot)) return;
    const id = spot as RideSpot;
    const r = this.i18n.t().ride;
    const retake = this.postcards.cards().has(postcardKey(island, id));
    this.flash.update((n) => n + 1);
    try {
      const image = await composePostcard(photo, {
        place: r.spots[id],
        island: r.islands[island],
        stamp: RIDE_STAMPS[island].icon,
        tint: RIDE_STAMPS[island].tint,
        date: new Date(),
      });
      await this.postcards.save(island, id, image);
    } catch (err) {
      console.warn('明信片做不出來', err);
      return;
    }
    const card = this.postcards.cards().get(postcardKey(island, id));
    if (!card) return;
    this.snapped.set({ url: card.url, spot: id, retake });
    clearTimeout(this.snapTimer);
    this.snapTimer = setTimeout(() => this.snapped.set(null), 3500);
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
