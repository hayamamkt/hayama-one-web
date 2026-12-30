import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';

/**
 * 拍照模式的操作：3:2 的取景框（外面壓暗，就是照片會裁出來的那一塊；直的拍是 2:3）、
 * 快門、自拍、轉直轉橫、拉近拉遠、往前騎。
 * 按「往前騎」不會直接走，先問「結束拍照嗎？」（asking 由騎車頁管：鍵盤按 Esc 或沒用到的鍵也會問）。
 * 轉頭、滑鼠點一下拍照、右鍵轉直轉橫都在 3D 場景裡處理，這裡只放按鈕。
 */
@Component({
  selector: 'app-ride-camera',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ride-camera.html',
  styleUrl: './ride-camera.css',
})
export class RideCamera {
  protected readonly i18n = inject(I18n);
  /** 正在問要不要結束拍照 */
  readonly asking = input(false);
  /** 相機直的拿 */
  readonly tall = input(false);
  /** 正在自拍 */
  readonly selfie = input(false);

  /** 正在跟著龍飛：不能自拍，「往前騎」變成收起相機 */
  readonly aloft = input(false);

  readonly shutter = output<void>();
  /** 相機轉直、轉橫 */
  readonly turn = output<void>();
  /** 轉過來自拍，或轉回去看前面 */
  readonly flip = output<void>();
  /** 拉近（正）拉遠（負），幾度 */
  readonly zoom = output<number>();
  /** 按了往前騎（還沒確定） */
  readonly forward = output<void>();
  /** 確定結束拍照 */
  readonly leave = output<void>();
  /** 不結束，繼續拍 */
  readonly stay = output<void>();
}
