import { effect, inject, Injectable } from '@angular/core';
import { Sfx } from './sfx';

/** 環境音的四層，每層 0～1 */
export interface AmbienceMix {
  /** 風：底子，騎越快越大 */
  wind: number;
  /** 樹葉沙沙：附近的樹越多越大 */
  leaves: number;
  /** 海浪：離海越近越大 */
  sea: number;
  /** 鳥叫：白天、樹多的地方多（晚上是 0） */
  birds: number;
}

/** 環境音整體多大聲（再乘上音效的總音量）：要比背景音樂小，只是氣氛 */
const LEVEL = 0.55;
/** 一波浪多久（秒）：湧上來比較快、退下去比較慢 */
const WAVE_IN = 2.4;
const WAVE_OUT = 4.6;

/**
 * 島上的環境音：風聲、樹葉聲、海浪、鳥叫。跟音效一樣全部用 Web Audio 當場合成，不用下載音檔。
 *
 * 跟著「音效」開關：關掉就靜音。首頁和騎車頁進來時 start()、離開時 stop()，
 * 中間用 set() 調四層的大小（騎車頁照腳踏車在哪裡算，首頁固定一組）。
 * 瀏覽器要使用者先點過、按過鍵才能出聲，所以等 Sfx 叫醒 AudioContext 才真的開始；切到別的分頁就安靜下來。
 */
@Injectable({ providedIn: 'root' })
export class Ambience {
  private readonly sfx = inject(Sfx);
  private users = 0;
  private mix: AmbienceMix = { wind: 0, leaves: 0, sea: 0, birds: 0 };
  private graph: Graph | null = null;

  constructor() {
    if (typeof document === 'undefined') return;
    effect(() => {
      const on = this.sfx.on() && this.sfx.awake();
      this.refresh(on);
    });
    document.addEventListener('visibilitychange', () => this.refresh());
  }

  /** 頁面要環境音了（回傳停掉的函式） */
  start(mix: AmbienceMix): () => void {
    this.users++;
    this.set(mix);
    this.refresh();
    return () => {
      this.users = Math.max(0, this.users - 1);
      this.refresh();
    };
  }

  /** 調四層的大小（慢慢滑過去，不會突然跳） */
  set(mix: AmbienceMix): void {
    this.mix = mix;
    this.graph?.apply(this.mix, this.audible() ? LEVEL : 0);
  }

  private audible(): boolean {
    return this.users > 0 && this.sfx.on() && this.sfx.awake() && !document.hidden;
  }

  private refresh(on = this.sfx.on() && this.sfx.awake()): void {
    if (typeof document === 'undefined') return;
    if (on && this.users > 0 && !this.graph) {
      const out = this.sfx.output();
      if (out) this.graph = new Graph(out.ctx, out.out);
    }
    this.graph?.apply(this.mix, this.audible() ? LEVEL : 0);
  }
}

/** 真的出聲的那一串節點：建好就一直開著，不要的時候音量轉到 0（開關很頻繁，重建反而會喀一聲） */
class Graph {
  private readonly master: GainNode;
  private readonly wind: GainNode;
  private readonly leaves: GainNode;
  private readonly sea: GainNode;
  private readonly birds: GainNode;
  private mix: AmbienceMix = { wind: 0, leaves: 0, sea: 0, birds: 0 };
  private level = 0;

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
  ) {
    this.master = gain(ctx, 0);
    this.master.connect(out);
    const noise = brownNoise(ctx, 4);
    const white = whiteNoise(ctx, 2);

    // 風：很低沉的雜音，一陣一陣（gust 慢慢飄）
    const gust = gain(ctx, 0.6);
    this.wind = gain(ctx, 0);
    loop(ctx, noise)
      .connect(lowpass(ctx, 380))
      .connect(gust)
      .connect(this.wind)
      .connect(this.master);

    // 樹葉沙沙：高頻的雜音，跟著同一陣風，再加一點細碎的抖動
    const rustle = gain(ctx, 0.3);
    this.leaves = gain(ctx, 0);
    loop(ctx, white)
      .connect(bandpass(ctx, 4200, 0.7))
      .connect(rustle)
      .connect(this.leaves)
      .connect(this.master);

    // 海浪：低通的雜音，一波湧上來、退下去；浪頭再加一點白沫的嘶嘶聲
    const swell = gain(ctx, 0.2);
    const foam = gain(ctx, 0);
    this.sea = gain(ctx, 0);
    loop(ctx, noise).connect(lowpass(ctx, 700)).connect(swell).connect(this.sea);
    loop(ctx, white)
      .connect(bandpass(ctx, 2600, 0.5))
      .connect(foam)
      .connect(this.sea);
    this.sea.connect(this.master);

    this.birds = gain(ctx, 0);
    this.birds.connect(this.master);

    this.gusts(gust.gain, rustle.gain);
    this.waves(swell.gain, foam.gain);
    this.chirps();
  }

  apply(mix: AmbienceMix, level: number): void {
    const t = this.ctx.currentTime;
    this.mix = mix;
    this.level = level;
    this.master.gain.setTargetAtTime(level, t, 0.4);
    this.wind.gain.setTargetAtTime(0.5 * mix.wind, t, 0.6);
    this.leaves.gain.setTargetAtTime(0.09 * mix.leaves, t, 0.6);
    this.sea.gain.setTargetAtTime(0.75 * mix.sea, t, 0.8);
    this.birds.gain.setTargetAtTime(0.25 * mix.birds, t, 0.8);
  }

  /** 每一兩秒換一個風的強弱：風大的時候樹葉跟著響 */
  private gusts(wind: AudioParam, rustle: AudioParam): void {
    const next = () => {
      const t = this.ctx.currentTime;
      const g = 0.35 + Math.random() * 0.65;
      wind.setTargetAtTime(g, t, 0.9);
      rustle.setTargetAtTime(0.15 + g * g * 0.85, t, 0.5);
      setTimeout(next, 1200 + Math.random() * 1800);
    };
    next();
  }

  /** 一波一波的浪：每一波大小有一點不一樣 */
  private waves(swell: AudioParam, foam: AudioParam): void {
    const next = () => {
      const t = this.ctx.currentTime;
      const peak = 0.6 + Math.random() * 0.4;
      swell.cancelScheduledValues(t);
      swell.setValueAtTime(swell.value, t);
      swell.linearRampToValueAtTime(peak, t + WAVE_IN);
      swell.linearRampToValueAtTime(0.15, t + WAVE_IN + WAVE_OUT);
      foam.cancelScheduledValues(t);
      foam.setValueAtTime(0, t + WAVE_IN * 0.7);
      foam.linearRampToValueAtTime(0.18 * peak, t + WAVE_IN);
      foam.linearRampToValueAtTime(0, t + WAVE_IN + 1.6);
      setTimeout(next, (WAVE_IN + WAVE_OUT) * 1000 * (0.85 + Math.random() * 0.3));
    };
    next();
  }

  /** 鳥叫：隔幾秒來一串啾啾，有時候左邊、有時候右邊。聽不到的時候就不叫（省電） */
  private chirps(): void {
    const next = () => {
      if (this.level > 0 && this.mix.birds > 0.05 && this.ctx.state === 'running') this.song();
      setTimeout(next, ((1.5 + Math.random() * 5) * 1000) / Math.max(0.4, this.mix.birds));
    };
    setTimeout(next, 1500);
  }

  /** 一串鳥叫：兩到五聲，每聲是一下往上（或往下）滑的短哨音 */
  private song(): void {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.birds);
    const base = 2600 + Math.random() * 1800;
    const up = Math.random() < 0.6;
    const n = 2 + Math.floor(Math.random() * 4);
    let t = ctx.currentTime + 0.02;
    for (let i = 0; i < n; i++) {
      const length = 0.05 + Math.random() * 0.07;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const from = base * (up ? 0.8 : 1.25);
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(base * (up ? 1.3 : 0.85), t + length);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(g).connect(pan);
      osc.start(t);
      osc.stop(t + length + 0.02);
      t += length + 0.03 + Math.random() * 0.08;
    }
  }
}

function gain(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function lowpass(ctx: AudioContext, freq: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  return f;
}

function bandpass(ctx: AudioContext, freq: number, q: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

/** 一直循環播的雜音（每一層從不同的地方開始，才不會聽得出是同一段） */
function loop(ctx: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start(0, Math.random() * buffer.duration);
  return src;
}

function whiteNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * 棕色雜音：白雜音一路累加（再拉回中間），聽起來低沉，像遠遠的風和海。
 * 循環播的時候頭尾要接得上，不然每一輪會「喀」一聲：多做一小段，把尾巴淡進開頭
 */
function brownNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const fade = Math.floor(ctx.sampleRate * 0.25);
  const n = Math.floor(ctx.sampleRate * seconds);
  const raw = new Float32Array(n + fade);
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    raw[i] = last * 3.5;
  }
  for (let i = 0; i < fade; i++) {
    const w = i / fade;
    raw[i] = raw[i] * w + raw[n + i] * (1 - w);
  }
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  buffer.getChannelData(0).set(raw.subarray(0, n));
  return buffer;
}
