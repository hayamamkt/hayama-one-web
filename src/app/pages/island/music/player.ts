/**
 * 島上的背景音樂：白天搖擺爵士、晚上 city pop。
 *
 * 用 <audio> 串流播放（整首解碼進記憶體一首就要幾十 MB，手機吃不消），
 * 再接進 Web Audio 用 GainNode 淡入淡出（iOS 不能用程式調 <audio> 的音量）。
 * 一首快結束時交叉淡入下一首；日夜切換時兩邊交叉淡入淡出；分頁切到背景就暫停。
 */

const PLAYLISTS = {
  day: ['seaside-swing', 'sunny-afternoon-swing', 'harbor-sun-swing'],
  night: ['neon-drive-by-the-sea'],
} as const;

type Mood = keyof typeof PLAYLISTS;

const VOLUME = 0.6;
/** 換歌、換日夜時交叉淡入淡出的秒數 */
const FADE = 4;

interface Voice {
  el: HTMLAudioElement;
  gain: GainNode;
  mood: Mood;
  /** 已經交棒給下一首（或正在淡出） */
  leaving: boolean;
}

export class IslandMusic {
  private readonly master: GainNode;
  private readonly voices = new Set<Voice>();
  /** 每個播放清單下一首播第幾首；從隨機一首開始，每次逛島聽到的不一樣 */
  private readonly cursor: Record<Mood, number> = {
    day: Math.floor(Math.random() * PLAYLISTS.day.length),
    night: Math.floor(Math.random() * PLAYLISTS.night.length),
  };
  private mood: Mood = 'day';
  private on = false;

  /** ctx 要在使用者點擊的當下建立（瀏覽器規定），所以由外面傳進來 */
  constructor(private readonly ctx: AudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  async start(night: boolean): Promise<void> {
    this.on = true;
    this.mood = night ? 'night' : 'day';
    await this.ctx.resume();
    this.ramp(this.master.gain, VOLUME, 1);
    this.play(this.mood);
  }

  stop(): void {
    this.on = false;
    this.ramp(this.master.gain, 0, 0.4);
    const voices = [...this.voices];
    setTimeout(() => {
      voices.forEach((v) => this.drop(v));
      if (!this.on) void this.ctx.suspend();
    }, 450);
  }

  setMood(night: boolean): void {
    const mood: Mood = night ? 'night' : 'day';
    if (mood === this.mood) return;
    this.mood = mood;
    if (!this.on) return;
    for (const v of this.voices) if (!v.leaving) this.fadeOut(v);
    this.play(mood);
  }

  dispose(): void {
    this.on = false;
    [...this.voices].forEach((v) => this.drop(v));
    document.removeEventListener('visibilitychange', this.onVisibility);
    void this.ctx.close();
  }

  private play(mood: Mood): void {
    const list = PLAYLISTS[mood];
    const name = list[this.cursor[mood] % list.length];
    this.cursor[mood]++;

    const el = new Audio(`/music/${name}.m4a`);
    el.preload = 'auto';
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(gain).connect(this.master);
    const voice: Voice = { el, gain, mood, leaving: false };
    this.voices.add(voice);

    // 快結束時交棒給同一個清單的下一首（只有一首就接回自己的開頭）
    const handOff = () => {
      if (voice.leaving || !this.on || mood !== this.mood) return;
      this.fadeOut(voice);
      this.play(mood);
    };
    el.addEventListener('timeupdate', () => {
      if (el.duration - el.currentTime < FADE) handOff();
    });
    el.addEventListener('ended', handOff);

    this.ramp(gain.gain, 1, FADE);
    void el.play().catch(() => this.drop(voice));
  }

  private fadeOut(v: Voice): void {
    v.leaving = true;
    this.ramp(v.gain.gain, 0, FADE);
    setTimeout(() => this.drop(v), FADE * 1000 + 100);
  }

  /** 停掉、拆掉，讓瀏覽器可以回收 */
  private drop(v: Voice): void {
    if (!this.voices.delete(v)) return;
    v.el.pause();
    v.el.removeAttribute('src');
    v.el.load();
    v.gain.disconnect();
  }

  private ramp(param: AudioParam, to: number, seconds: number): void {
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(to, now + seconds);
  }

  private readonly onVisibility = () => {
    if (!this.on) return;
    if (document.hidden) {
      for (const v of this.voices) v.el.pause();
      void this.ctx.suspend();
    } else {
      void this.ctx.resume();
      for (const v of this.voices) void v.el.play().catch(() => undefined);
    }
  };
}
