import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { CharmCase, CHARMS_PER_PLATE } from '../../../core/site/charms';
import { DEFAULT_INITIALS, isFineInitials } from '../../../core/site/initials';
import { formatTime, type RideIsland } from '../../../core/site/ride';
import { FASTEST, Visitors } from '../../../core/site/visitors';
import { CharmPic } from '../../../shared/charms/charm-pic';
import { InitialsPicker } from '../../../shared/initials/initials-picker';

/**
 * 秒數牌：最佳紀錄、像街機那樣選 3 個字元、挑最多 3 個吊飾，同意了才掛到碼頭。
 * 一人一塊，隨時能換吊飾、換字元，也能收回。
 */
@Component({
  selector: 'app-ride-plate',
  imports: [CharmPic, InitialsPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ride-plate.html',
  styleUrl: './ride-plate.css',
})
export class RidePlate {
  protected readonly i18n = inject(I18n);
  protected readonly box = inject(CharmCase);
  private readonly visitors = inject(Visitors);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly island = input.required<RideIsland>();
  /** 最佳紀錄（秒） */
  readonly seconds = input.required<number>();
  /** 關掉了；hung 是這次有沒有掛（或更新） */
  readonly closed = output<{ hung: boolean }>();

  protected readonly initials = signal(DEFAULT_INITIALS);
  protected readonly charms = signal<readonly string[]>([]);
  protected readonly state = signal<'edit' | 'saving' | 'saved' | 'failed' | 'removed'>('edit');
  protected readonly max = CHARMS_PER_PLATE;
  protected readonly formatTime = formatTime;
  protected readonly mine = computed(() => this.visitors.mine()[this.island()] ?? null);
  /** 掛過更快的（同一台裝置的最佳紀錄被清掉時）就留著快的 */
  protected readonly time = computed(() =>
    Math.min(this.seconds(), this.mine()?.seconds ?? Infinity),
  );
  protected readonly fine = computed(() => isFineInitials(this.initials()));
  protected readonly tooFast = computed(() => this.time() < FASTEST);
  private hung = false;

  constructor() {
    afterNextRender(() => {
      const mine = this.mine();
      if (mine) {
        this.initials.set(mine.initials);
        this.charms.set(mine.charms);
      }
      this.dialog().nativeElement.showModal();
    });
  }

  protected toggle(id: string): void {
    const list = this.charms();
    if (list.includes(id)) this.charms.set(list.filter((c) => c !== id));
    else if (list.length < this.max) this.charms.set([...list, id]);
    this.touched();
  }

  protected async hang(): Promise<void> {
    if (!this.fine() || this.tooFast() || this.state() === 'saving') return;
    this.state.set('saving');
    try {
      await this.visitors.savePlate(this.island(), {
        initials: this.initials(),
        seconds: this.time(),
        charms: this.charms(),
      });
      this.hung = true;
      this.state.set('saved');
    } catch (err) {
      console.warn('秒數牌掛不上去', err);
      this.state.set('failed');
    }
  }

  protected async remove(): Promise<void> {
    this.state.set('saving');
    try {
      await this.visitors.takeBack(this.island(), 'plates');
      this.hung = false;
      this.state.set('removed');
    } catch (err) {
      console.warn('秒數牌收不回來', err);
      this.state.set('failed');
    }
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected done(): void {
    this.closed.emit({ hung: this.hung });
  }

  protected touched(): void {
    if (this.state() !== 'saving') this.state.set('edit');
  }
}
