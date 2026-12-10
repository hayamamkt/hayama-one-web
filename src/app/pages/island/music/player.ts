/**
 * 島上的背景音樂：白天搖擺爵士、晚上 city pop，全部現場合成。
 *
 * 排程用 lookahead：每 0.1 秒看一次，把接下來 0.4 秒內要開始的小節先排好，
 * 音符時間交給 AudioContext，節奏才不會被 JavaScript 的計時誤差拖到。
 * 日夜切換時兩首歌交叉淡入淡出；分頁切到背景就暫停。
 */
import { CityPop } from './citypop';
import { Jazz } from './jazz';
import { Song } from './song';
import { Synth } from './synth';

const VOLUME = 0.7;
const FADE = 2.5;
const LOOKAHEAD = 0.4;
const TICK_MS = 100;

interface Track {
  song: Song;
  gain: GainNode;
  index: number;
  next: number;
  /** 淡出到這個時間就停止排程；null 表示正在播 */
  until: number | null;
  playing: boolean;
}

export class IslandMusic {
  private readonly master: GainNode;
  private readonly tracks: { day: Track; night: Track };
  private night = false;
  private on = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  /** ctx 要在使用者點擊的當下建立（瀏覽器規定），所以由外面傳進來 */
  constructor(private readonly ctx: AudioContext) {
    const synth = new Synth(ctx);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    const track = (make: (out: AudioNode) => Song): Track => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.master);
      return { song: make(gain), gain, index: 0, next: 0, until: null, playing: false };
    };
    this.tracks = {
      day: track((out) => new Jazz(synth, out)),
      night: track((out) => new CityPop(synth, out)),
    };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  async start(night: boolean): Promise<void> {
    this.on = true;
    await this.ctx.resume();
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(VOLUME, now + 1);
    this.night = night;
    this.fadeIn(this.current());
    this.tick();
    this.timer ??= setInterval(this.tick, TICK_MS);
  }

  stop(): void {
    this.on = false;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.4);
    this.halt();
    // 等淡出完再讓音效卡休息；下次打開從頭開始
    setTimeout(() => {
      if (!this.on) void this.ctx.suspend();
    }, 500);
  }

  setMood(night: boolean): void {
    if (night === this.night) return;
    const from = this.current();
    this.night = night;
    if (!this.on) return;
    this.fadeOut(from);
    this.fadeIn(this.current());
  }

  dispose(): void {
    this.halt();
    document.removeEventListener('visibilitychange', this.onVisibility);
    void this.ctx.close();
  }

  private current(): Track {
    return this.night ? this.tracks.night : this.tracks.day;
  }

  private fadeIn(tr: Track): void {
    const now = this.ctx.currentTime;
    if (!tr.playing) {
      tr.playing = true;
      tr.index = 0;
      tr.next = now + 0.1;
    }
    tr.until = null;
    tr.gain.gain.cancelScheduledValues(now);
    tr.gain.gain.setValueAtTime(tr.gain.gain.value, now);
    tr.gain.gain.linearRampToValueAtTime(1, now + FADE);
  }

  private fadeOut(tr: Track): void {
    const now = this.ctx.currentTime;
    tr.until = now + FADE;
    tr.gain.gain.cancelScheduledValues(now);
    tr.gain.gain.setValueAtTime(tr.gain.gain.value, now);
    tr.gain.gain.linearRampToValueAtTime(0, now + FADE);
  }

  /** 停止排程，兩首歌都回到開頭 */
  private halt(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    for (const tr of [this.tracks.day, this.tracks.night]) {
      tr.playing = false;
      tr.until = null;
      tr.gain.gain.cancelScheduledValues(now);
      tr.gain.gain.setValueAtTime(0, now + 0.45);
    }
  }

  private readonly tick = () => {
    const now = this.ctx.currentTime;
    for (const tr of [this.tracks.day, this.tracks.night]) {
      if (!tr.playing) continue;
      if (tr.until !== null && now > tr.until) {
        tr.playing = false;
        continue;
      }
      // 分頁卡住太久的話，不要一口氣補排一堆過去的小節
      if (tr.next < now) tr.next = now + 0.05;
      const barLen = (60 / tr.song.bpm) * 4;
      while (tr.next < now + LOOKAHEAD) {
        tr.song.bar(tr.index++, tr.next);
        tr.next += barLen;
      }
    }
  };

  private readonly onVisibility = () => {
    if (!this.on) return;
    if (document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  };
}
