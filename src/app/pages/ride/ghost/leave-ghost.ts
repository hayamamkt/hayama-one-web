import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import type { RideIsland } from '../../../core/site/ride';
import { type Ghost, Visitors } from '../../../core/site/visitors';

/** 騎回碼頭時問一聲：要不要把這一趟的身影留在島上。按了才會存，存了也能收回 */
@Component({
  selector: 'app-leave-ghost',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let g = i18n.t().ride.ghost;
    @switch (state()) {
      @case ('saved') {
        <p role="status">{{ g.saved }}</p>
        <button type="button" (click)="undo()">{{ g.undo }}</button>
      }
      @case ('undone') {
        <p role="status">{{ g.undone }}</p>
      }
      @case ('failed') {
        <p role="status">{{ g.failed }}</p>
      }
      @default {
        <p>{{ g.ask }}</p>
        <button type="button" [disabled]="state() === 'saving'" (click)="leave()">
          👻 {{ state() === 'saving' ? g.saving : g.leave }}
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: 8px;
      margin: 0 0 16px;
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--siroll-100);
    }
    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
    }
    button {
      min-height: 40px;
      padding: 0 18px;
      border: 0;
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-weight: 800;
      cursor: pointer;
    }
  `,
})
export class LeaveGhost {
  protected readonly i18n = inject(I18n);
  private readonly visitors = inject(Visitors);
  readonly island = input.required<RideIsland>();
  readonly ghost = input.required<Ghost>();
  protected readonly state = signal<'ask' | 'saving' | 'saved' | 'failed' | 'undone'>('ask');

  protected leave(): Promise<void> {
    return this.run(() => this.visitors.saveGhost(this.island(), this.ghost()), 'saved');
  }

  protected undo(): Promise<void> {
    return this.run(() => this.visitors.takeBack(this.island(), 'rides'), 'undone');
  }

  private async run(job: () => Promise<void>, done: 'saved' | 'undone'): Promise<void> {
    if (this.state() === 'saving') return;
    this.state.set('saving');
    try {
      await job();
      this.state.set(done);
    } catch (err) {
      console.warn('身影存不了', err);
      this.state.set('failed');
    }
  }
}
