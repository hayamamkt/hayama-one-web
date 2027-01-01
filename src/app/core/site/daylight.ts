import { computed, Injectable, signal } from '@angular/core';

/** 島上的天色，照一天的順序；按鈕也照這樣排 */
export const HOURS = ['dawn', 'day', 'dusk', 'night'] as const;
export type Hour = (typeof HOURS)[number];
/** 傍晚和清晨：時鐘到了，天色會自己換過去 */
export type Golden = 'dusk' | 'dawn';

/** 清晨、傍晚各一小時，從幾點開始（訪客自己的時鐘；5.5 是五點半）。取台灣一年日出、日落的中間 */
export const GOLDEN_FROM: Readonly<Record<Golden, number>> = { dawn: 5.5, dusk: 17.5 };
/** 網址加 `?sky=dusk`（dawn、day、dusk、night）：不管現在幾點，都看得到那個天色 */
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
 * - 剛進來是白天；訪客的時鐘真的到傍晚、清晨時是夕陽、日出，過了那段時間，傍晚接夜晚、清晨接白天
 * - 四種天色隨時都能按。按過就停在那裡，不再跟著時鐘
 */
@Injectable({ providedIn: 'root' })
export class Daylight {
  readonly hour = signal<Hour>('day');
  readonly night = computed(() => this.hour() === 'night');

  private started = false;
  /** 指定了天色（按過按鈕、網址寫了），不看時鐘 */
  private manual = false;
  /** 上次看時鐘是清晨還是傍晚 */
  private golden: Golden | null = null;

  /** 開始看時鐘。頁面在瀏覽器畫好之後呼叫（預渲染不知道訪客幾點），叫幾次都沒關係 */
  start(search = location.search): void {
    if (this.started) return;
    this.started = true;
    const asked = parseSky(new URLSearchParams(search).get(SKY_PARAM));
    if (asked) return this.choose(asked);
    this.look(new Date());
    setInterval(() => this.look(new Date()), CLOCK_EVERY);
  }

  /** 按了按鈕 */
  choose(hour: Hour): void {
    this.manual = true;
    this.hour.set(hour);
  }

  /** 看一眼時鐘：進入、離開傍晚和清晨時換天色 */
  look(time: Date): void {
    const was = this.golden;
    const now = goldenAt(time);
    if (this.manual || now === was) return;
    this.golden = now;
    this.hour.set(now ?? (was === 'dusk' ? 'night' : 'day'));
  }
}
