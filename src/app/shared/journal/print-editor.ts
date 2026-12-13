import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import {
  FRAMES,
  type Frame,
  type Photo,
  type Print,
  tidyPrint,
  ZOOM_MAX,
} from '../../core/site/photos';
import { ScoreSheet } from './score-sheet';
import { PrintView } from './print';

/**
 * 調整書裡的一張照片：換裁切的形狀、放大縮小、拖曳移動、旋轉；也可以跟前後換位置、拿下來、丟掉、寄給朋友。
 * 改了就馬上送出去（changed），由照片書存起來。
 */
@Component({
  selector: 'app-print-editor',
  imports: [PrintView, ScoreSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './print-editor.html',
  styleUrl: './print-editor.css',
})
export class PrintEditor {
  protected readonly i18n = inject(I18n);
  readonly photo = input.required<Photo>();
  /** 在書裡是第一張、最後一張（不能再往前、往後） */
  readonly first = input(false);
  readonly last = input(false);
  readonly canShare = input(false);

  readonly changed = output<Print>();
  readonly move = output<-1 | 1>();
  readonly unpaste = output<void>();
  readonly discard = output<void>();
  readonly send = output<void>();
  readonly done = output<void>();

  protected readonly frames = FRAMES;
  protected readonly zoomMax = ZOOM_MAX;
  /** 正在調的樣子（照片換了就重來） */
  protected readonly print = linkedSignal(() => this.photo().book!);

  private drag: { id: number; x: number; y: number; w: number; h: number } | null = null;

  protected set(change: Partial<Print>): void {
    const next = tidyPrint({ ...this.print(), ...change });
    this.print.set(next);
    this.changed.emit(next);
  }

  protected setFrame(frame: Frame): void {
    this.set({ frame });
  }

  protected turn(): void {
    this.set({ rotate: this.print().rotate + 90 });
  }

  protected reset(): void {
    this.set({ frame: this.photo().shape, zoom: 1, x: 0, y: 0, rotate: 0 });
  }

  protected num(e: Event): number {
    return Number((e.target as HTMLInputElement).value);
  }

  /** 拖曳照片：手指往右拉，照片跟著往右，看到的是左邊那一塊 */
  protected down(e: PointerEvent): void {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const box = el.getBoundingClientRect();
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, w: box.width, h: box.height };
  }

  protected moveDrag(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const { zoom, x, y } = this.print();
    const k = 2.4 / zoom;
    this.set({ x: x - ((e.clientX - d.x) / d.w) * k, y: y - ((e.clientY - d.y) / d.h) * k });
    d.x = e.clientX;
    d.y = e.clientY;
  }

  protected up(): void {
    this.drag = null;
  }
}
