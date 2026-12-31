import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { CharmCase } from '../../../core/site/charms';
import { GOOGLE_CLIENT_ID, googleButton, inAppBrowser } from '../../../core/site/google-login';
import { DEFAULT_INITIALS, isFineInitials } from '../../../core/site/initials';
import { faceImage, outfitMemory } from '../../../core/site/outfit';
import { Residents } from '../../../core/site/resident';
import { CharmPic } from '../../../shared/charms/charm-pic';
import { InitialsPicker } from '../../../shared/initials/initials-picker';

/** issued：這次剛領的，摳摳會講一句；restored：從 Google 帳號找回來的 */
export interface CardClosed {
  issued: boolean;
  restored: boolean;
}

type Status = 'idle' | 'working' | 'found' | 'bound' | 'failed' | 'other' | 'cancelled';

/**
 * 島民證：正面是大頭照、3 個字元和第一次上島的日期，背面把換到的吊飾蓋成章。
 * 還沒辦的在這裡選字元、領證；綁 Google 帳號、找回舊的證、登出和註銷也都在這裡（做法見 core/site/resident.ts）。
 */
@Component({
  selector: 'app-resident-card',
  imports: [CharmPic, InitialsPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './resident-card.html',
  styleUrl: './resident-card.css',
})
export class ResidentCard {
  protected readonly i18n = inject(I18n);
  protected readonly residents = inject(Residents);
  protected readonly box = inject(CharmCase);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly login = viewChild<ElementRef<HTMLElement>>('login');

  /** 穿著現在這一身的大頭照；沒有 3D 就用換裝面板那張 */
  readonly photo = input<string | null>(null);
  readonly closed = output<CardClosed>();

  protected readonly face = computed(() => this.photo() ?? faceImage(outfitMemory.get().rider));
  protected readonly draft = signal(DEFAULT_INITIALS);
  /** 正在選字元：還沒辦，或按了改字元 */
  protected readonly editing = signal(!this.residents.card());
  protected readonly fine = computed(() => isFineInitials(this.draft()));
  protected readonly back = signal(false);
  protected readonly status = signal<Status>('idle');
  protected readonly date = computed(() =>
    new Intl.DateTimeFormat(this.i18n.lang(), { dateStyle: 'long' }).format(
      new Date(`${this.residents.since()}T12:00`),
    ),
  );
  /** 按了註銷，正在確認 */
  protected readonly leaving = signal(false);
  protected readonly canLogin = !!GOOGLE_CLIENT_ID;
  protected readonly inApp = signal(false);
  private readonly result: CardClosed = { issued: false, restored: false };

  constructor() {
    afterNextRender(() => {
      this.draft.set(this.residents.initials() ?? DEFAULT_INITIALS);
      this.inApp.set(inAppBrowser());
      this.dialog().nativeElement.showModal();
      void this.residents.refresh();
    });
    effect(() => {
      const host = this.login()?.nativeElement;
      if (!host) return;
      googleButton(host, this.i18n.lang(), (credential) => void this.signIn(credential)).catch(
        (err) => {
          console.warn(err);
          this.status.set('failed');
        },
      );
    });
  }

  protected issue(): void {
    if (!this.fine()) return;
    this.result.issued ||= !this.residents.card();
    this.residents.issue(this.draft());
    this.editing.set(false);
    this.status.set('idle');
  }

  /** Google 登入好了：正在註銷就刪掉，不然就是綁定或找回來 */
  private async signIn(credential: string): Promise<void> {
    if (this.status() === 'working') return;
    this.status.set('working');
    try {
      if (this.leaving()) {
        if (!(await this.residents.confirm(credential))) return this.status.set('other');
        return await this.cancel();
      }
      const found = await this.residents.signIn(credential, this.draft());
      this.result.restored ||= found;
      this.editing.set(false);
      this.status.set(found ? 'found' : 'bound');
    } catch (err) {
      console.warn('島民證登入失敗', err);
      this.status.set('failed');
    }
  }

  protected signOut(): void {
    this.residents.signOut();
    this.dismiss('idle');
  }

  protected async cancel(): Promise<void> {
    await this.residents.cancel();
    this.dismiss('cancelled');
  }

  private dismiss(status: Status): void {
    this.leaving.set(false);
    this.back.set(false);
    this.editing.set(true);
    this.result.issued = false;
    this.status.set(status);
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected done(): void {
    this.closed.emit(this.result);
  }
}
