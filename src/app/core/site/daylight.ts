import { computed, Injectable, signal } from '@angular/core';

/** 島上的天色 */
export const HOURS = ['day', 'dusk', 'night', 'dawn'] as const;
export type Hour = (typeof HOURS)[number];
/** 傍晚和清晨：天色跟著訪客的時鐘 */
export type Golden = 'dusk' | 'dawn';

/** 清晨、傍晚各一小時，從幾點開始（訪客自己的時鐘；5.5 是五點半）。取台灣一年日出、日落的中間 */
export const GOLDEN_FROM: Readonly<Record<Golden, number>> = { dawn: 5.5, dusk: 17.5 };
/** 網址加 `?sky=dusk`（day、dusk、night、dawn）：不管現在幾點，都看得到那個天色 */
export const SKY_PARAM = 'sky';
/** 多久看一次時鐘（毫秒） */
const CLOCK_EVERY = 20_000;

/** 這個時間是清晨還是傍晚；都不是就是 null */
export function goldenAt(time: Date): Golden | null {
  const h = time.getHours() + time.getMinutes() / 60;
  const inside = (g: Golden) => h >= GOLDEN_FROM[g] && h < GOLDEN_FROM[g] + 1;
  return inside('dawn') ? 'dawn' : inside('dusk') ? 'dusk' : null;
}

export function parseSky(value: string | null): Hour | null {
  return HOURS.find((h) => h === value) ?? null;
}

/**
 * 島上現在的天色，首頁和騎車頁共用（換頁也接得起來）。
 *
 * - 平常是白天，按鈕可以換成夜晚
 * - 訪客的時鐘真的到傍晚、清晨時，天色自己停在夕陽、日出；過了那段時間，傍晚接夜晚、清晨接白天
 * - 自己按過按鈕就聽按鈕的，不再跟著時鐘；按「夕陽」「日出」又會跟著時鐘走
 */
@Injectable({ providedIn: 'root' })
export class Daylight {
  readonly hour = signal<Hour>('day');
  /** 現在可以看夕陽還是日出（不是那個時間就是 null，按鈕不出現） */
  readonly golden = signal<Golden | null>(null);
  readonly night = computed(() => this.hour() === 'night');

  private started = false;
  private manual = false;

  /** 開始看時鐘。頁面在瀏覽器畫好之後呼叫（預渲染不知道訪客幾點），叫幾次都沒關係 */
  start(search = location.search): void {
    if (this.started) return;
    this.started = true;
    const asked = parseSky(new URLSearchParams(search).get(SKY_PARAM));
    if (asked) {
      this.hour.set(asked);
      if (asked === 'dusk' || asked === 'dawn') this.golden.set(asked);
      return; // 指定了天色就停在那裡，不看時鐘
    }
    this.look(new Date());
    setInterval(() => this.look(new Date()), CLOCK_EVERY);
  }

  /** 按了按鈕 */
  choose(hour: Hour): void {
    this.manual = hour !== this.golden();
    this.hour.set(hour);
  }

  /** 看一眼時鐘：進入、離開傍晚和清晨時換天色 */
  look(time: Date): void {
    const was = this.golden();
    const now = goldenAt(time);
    if (now === was) return;
    this.golden.set(now);
    if (this.manual) return;
    this.hour.set(now ?? (was === 'dusk' ? 'night' : 'day'));
  }
}
