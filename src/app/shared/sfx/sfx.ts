import { Injectable, signal } from '@angular/core';

/** 會發出的聲音 */
export type Sound =
  | 'star'
  | 'allStars'
  | 'record'
  | 'shutter'
  | 'choose'
  | 'bell'
  | 'card'
  | 'chomp'
  | 'pull'
  | 'puliu'
  | 'puliuAsleep';

const KEY = 'hayama.sfx';
const VOLUME = 0.35;
/** 吃星星的音一顆比一顆高，走五聲音階（Do Re Mi Sol La），一輪後回到低音 */
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];
/** 噗溜的嗓音（tools/sfx/puliu-voice.py 做的）：平常喊的、睡著時的夢話 */
const PULIU = { awake: '/sfx/puliu.wav', asleep: '/sfx/puliu-asleep.wav' };
/** 噗溜每一聲的音高換著來，連點才不會像按鈴 */
const PULIU_LIFTS = [1, 0.96, 1.04];

/**
 * 全站共用的音效：用 Web Audio 當場合成，只有噗溜的嗓音是音檔（兩個各約 20 KB，第一次喊才下載）。
 * 預設開著，可以關（記在瀏覽器）。瀏覽器規定要使用者先點過、按過鍵才能出聲，
 * 所以第一次點擊或按鍵時才建立 AudioContext；在那之前的聲音就靜靜跳過。
 */
@Injectable({ providedIn: 'root' })
export class Sfx {
  readonly on = signal(readOn());
  /** AudioContext 叫醒了（使用者點過、按過鍵）：環境音等這個才開始 */
  readonly awake = signal(false);

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  /** 下載好的噗溜嗓音、喊了幾聲、正在喊的那一聲 */
  private readonly voices = new Map<string, AudioBuffer>();
  private calls = 0;
  private calling: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** 正在叫醒 AudioContext：這時要出的聲音等它醒了再響 */
  private waking: Promise<void> | null = null;

  constructor() {
    if (typeof document === 'undefined') return; // 預渲染時沒有瀏覽器
    // 手機上手指按下去（pointerdown）還不算「使用者操作過」，放開才算，所以聽 pointerup；
    // 叫醒成功才拆掉，沒成功下一次點擊再試
    const events = ['pointerup', 'keydown', 'click'] as const;
    const unlock = async () => {
      if (!this.on()) return;
      await this.wake();
      if (this.ctx?.state !== 'running') return;
      for (const e of events) document.removeEventListener(e, unlock, true);
    };
    for (const e of events) document.addEventListener(e, unlock, true);
  }

  toggle(): void {
    const on = !this.on();
    this.on.set(on);
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // 存不了就算了，下次還是預設開著
    }
    if (on) {
      // 打開時「嗒」一聲，讓人知道有聲音了（要等 AudioContext 醒過來才響得出來）
      void this.wake().then(() => this.play('choose'));
    } else {
      void this.ctx?.suspend();
    }
  }

  /** n：第幾顆星星（吃星星的音一顆比一顆高） */
  play(sound: Sound, n = 0): void {
    const ctx = this.ctx;
    if (!this.on() || !ctx || document.hidden) return;
    if (ctx.state !== 'running') {
      // 剛點下去的那一刻 AudioContext 還在醒，等一下下就好；
      // 醒不來、或拖太久才醒（例如等到下一次點擊），就不補播，免得一堆舊的聲音一起響
      const asked = performance.now();
      void this.waking?.then(() => {
        if (ctx.state === 'running' && performance.now() - asked < 500) this.play(sound, n);
      });
      return;
    }
    const t = ctx.currentTime + 0.01;
    switch (sound) {
      case 'star': {
        const base = 880 * semis(PENTATONIC[n % PENTATONIC.length]);
        this.tone(base, t, 0.09, 'triangle', 0.5);
        this.tone(base * 1.5, t + 0.06, 0.22, 'triangle', 0.45);
        this.tone(base * 3, t + 0.06, 0.18, 'sine', 0.12);
        break;
      }
      case 'allStars':
        // Do Mi Sol 高音 Do，最後一個拉長
        [523.25, 659.25, 783.99].forEach((f, i) =>
          this.tone(f, t + i * 0.11, 0.16, 'square', 0.16),
        );
        this.tone(1046.5, t + 0.33, 0.7, 'square', 0.16);
        this.tone(1318.5, t + 0.33, 0.7, 'triangle', 0.2);
        break;
      case 'record':
        // 新紀錄：在號角後面再撒一把亮晶晶
        for (let i = 0; i < 7; i++) {
          this.tone(1568 * semis(PENTATONIC[i]), t + 0.75 + i * 0.05, 0.25, 'sine', 0.18);
        }
        break;
      case 'shutter':
        // 喀、嚓：兩下短促的雜音，第二下低一點
        this.burst(t, 0.025, 3200, 0.9);
        this.burst(t + 0.07, 0.05, 1800, 0.7);
        break;
      case 'choose':
        this.tone(1320, t, 0.06, 'sine', 0.35);
        break;
      case 'bell':
        // 腳踏車鈴「叮鈴」：兩下，帶一點不和諧的泛音才像金屬
        for (const at of [t, t + 0.14]) {
          this.tone(2093, at, 0.5, 'sine', 0.3);
          this.tone(2093 * 2.76, at, 0.25, 'sine', 0.08);
        }
        break;
      case 'card':
        // 照片收進底片匣：紙「咻」一下
        this.burst(t, 0.22, 900, 0.35, 4000);
        break;
      case 'chomp':
        // 寶箱怪跳出來：低吼往下滑，接著木頭蓋子喀喀喀咬三下
        this.slide(220, 70, t, 0.45, 0.35);
        for (let i = 0; i < 3; i++) this.burst(t + 0.18 + i * 0.13, 0.05, 600, 0.9);
        break;
      case 'pull':
        // 摳摳掏出吊飾：袋子裡翻兩下，「ㄉㄨㄞ」一聲蹦出來（第 0.55 秒），最後「叮」（全長約 1.6 秒）
        this.tone(150, t, 0.09, 'triangle', 0.5);
        this.tone(190, t + 0.16, 0.09, 'triangle', 0.5);
        this.slide(240, 980, t + 0.32, 0.24, 0.42, 'triangle');
        this.boing(330, 520, t + 0.55, 0.62, 0.6);
        this.tone(1760, t + 1.1, 0.5, 'sine', 0.3);
        this.tone(1760 * 2.76, t + 1.1, 0.2, 'sine', 0.07);
        break;
      case 'puliu':
        void this.call(PULIU.awake, PULIU_LIFTS[this.calls++ % PULIU_LIFTS.length], 0.9);
        break;
      case 'puliuAsleep':
        // 說夢話：同一副嗓子，小小聲、多一點氣音，不壓低
        void this.call(PULIU.asleep, 1, 0.4);
        break;
    }
  }

  /** 建立或叫醒 AudioContext（一定要在使用者點擊、按鍵的當下呼叫） */
  private async wake(): Promise<void> {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = VOLUME;
      this.master.connect(this.ctx.destination);
    }
    this.waking = this.ctx.resume();
    await this.waking;
    this.waking = null;
    if (this.ctx.state === 'running') this.awake.set(true);
  }

  /** 給環境音（ambience.ts）用：同一個 AudioContext 和總音量；還沒叫醒是 null */
  output(): { ctx: AudioContext; out: AudioNode } | null {
    return this.ctx && this.master ? { ctx: this.ctx, out: this.master } : null;
  }

  /** 一個音：很快起音、指數衰減 */
  private tone(freq: number, at: number, length: number, type: OscillatorType, peak: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.master!);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** 一個滑音（從 from 滑到 to）：鋸齒波像低吼，三角波像「啾」 */
  private slide(
    from: number,
    to: number,
    at: number,
    length: number,
    peak: number,
    type: OscillatorType = 'sawtooth',
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.master!);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** 彈簧：音高一邊往上爬、一邊上下抖，越抖越慢越小 */
  private boing(from: number, to: number, at: number, length: number, peak: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    wobble.frequency.setValueAtTime(19, at);
    wobble.frequency.linearRampToValueAtTime(11, at + length);
    depth.gain.setValueAtTime(150, at);
    depth.gain.linearRampToValueAtTime(20, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    wobble.connect(depth).connect(osc.frequency);
    osc.connect(gain).connect(this.master!);
    for (const o of [osc, wobble]) {
      o.start(at);
      o.stop(at + length + 0.02);
    }
  }

  /**
   * 噗溜喊一聲（speed：放快一點就高一點）。上一聲還沒喊完就換氣重喊，不會好幾聲疊在一起。
   * 第一聲要等下載，太久才下載好就不補喊，免得泡泡都收了才出聲
   */
  private async call(file: string, speed: number, peak: number): Promise<void> {
    const ctx = this.ctx!;
    let voice = this.voices.get(file);
    if (!voice) {
      const asked = performance.now();
      try {
        const res = await fetch(file);
        if (!res.ok) return;
        voice = await ctx.decodeAudioData(await res.arrayBuffer());
      } catch {
        return; // 沒下載到就只冒泡泡，下次點再試
      }
      this.voices.set(file, voice);
      if (!this.on() || performance.now() - asked > 800) return;
    }
    const at = ctx.currentTime + 0.01;
    if (this.calling) {
      this.calling.gain.gain.setTargetAtTime(0, at, 0.008);
      this.calling.src.stop(at + 0.05);
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = voice;
    src.playbackRate.value = speed;
    gain.gain.value = peak;
    src.connect(gain).connect(this.master!);
    src.start(at);
    const calling = (this.calling = { src, gain });
    src.onended = () => {
      if (this.calling === calling) this.calling = null;
    };
  }

  /** 一段濾過的雜音：快門、紙張。sweepTo 有給的話，濾波頻率會滑過去（咻） */
  private burst(at: number, length: number, freq: number, peak: number, sweepTo?: number): void {
    const ctx = this.ctx!;
    this.noise ??= whiteNoise(ctx);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(freq, at);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.004, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(at);
    src.stop(at + length + 0.02);
  }
}

function readOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

/** 升幾個半音的頻率倍數 */
function semis(n: number): number {
  return 2 ** (n / 12);
}

function whiteNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
