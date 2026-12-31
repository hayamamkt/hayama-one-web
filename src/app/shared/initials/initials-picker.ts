import { ChangeDetectionStrategy, Component, ElementRef, inject, model } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { isInitials, spin } from '../../core/site/initials';

/** 像街機那樣選 3 個字元：上下轉，電腦也可以直接打字。秒數牌和島民證共用 */
@Component({
  selector: 'app-initials-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'i18n.t().ride.plate.initials' },
  template: `
    @let p = i18n.t().ride.plate;
    @for (i of [0, 1, 2]; track i) {
      @let n = '' + (i + 1);
      <div class="wheel">
        <button type="button" [attr.aria-label]="p.up.replace('{n}', n)" (click)="turn(i, 1)">
          ▲
        </button>
        <span
          class="letter"
          role="spinbutton"
          tabindex="0"
          [attr.aria-label]="p.initials + ' ' + n"
          [attr.aria-valuetext]="value()[i]"
          (keydown)="type($event, i)"
          >{{ value()[i] }}</span
        >
        <button type="button" [attr.aria-label]="p.down.replace('{n}', n)" (click)="turn(i, -1)">
          ▼
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      --cell: 56px;
      display: flex;
      gap: calc(var(--cell) * 0.18);
    }
    .wheel {
      display: grid;
      justify-items: center;
    }
    button {
      width: var(--cell);
      height: 40px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .letter {
      display: grid;
      place-items: center;
      width: var(--cell);
      height: calc(var(--cell) * 1.07);
      border-radius: 10px;
      background: #2b2f36;
      color: #ffd34d;
      font:
        900 calc(var(--cell) * 0.71) ui-monospace,
        Menlo,
        Consolas,
        monospace;
    }
    .letter:focus-visible {
      outline: 3px solid var(--focus, var(--siroll-500));
    }
  `,
})
export class InitialsPicker {
  protected readonly i18n = inject(I18n);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly value = model.required<string>();

  protected turn(i: number, step: 1 | -1): void {
    this.value.update((s) => spin(s, i, step));
  }

  /** 電腦可以直接打字：打一個換一格 */
  protected type(e: KeyboardEvent, i: number): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      return this.turn(i, e.key === 'ArrowUp' ? 1 : -1);
    }
    const s = this.value();
    const next = s.slice(0, i) + e.key.toUpperCase() + s.slice(i + 1);
    if (e.key.length !== 1 || !isInitials(next)) return;
    e.preventDefault();
    this.value.set(next);
    this.host.querySelectorAll<HTMLElement>('.letter')[i + 1]?.focus();
  }
}
