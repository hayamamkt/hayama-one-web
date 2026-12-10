/**
 * 合成器樂器：全部用 Web Audio 現場合成，沒有任何音檔。
 * 每個方法在指定時間 t（AudioContext 時間，秒）排一個音，排完就不用管，播完節點會自己被回收。
 */
import { freq } from './theory';

export interface Bus {
  /** 乾聲 */
  dry: AudioNode;
  /** 送殘響 */
  wet: AudioNode;
}

export class Synth {
  private readonly noise: AudioBuffer;

  constructor(readonly ctx: AudioContext) {
    this.noise = makeNoise(ctx);
  }

  /** 建立一組輸出：乾聲接到 out，另一路經過殘響（和可選的回音）再接到 out */
  bus(out: AudioNode, opts: { reverb: number; echo?: { time: number; feedback: number; mix: number } }): Bus {
    const { ctx } = this;
    const dry = ctx.createGain();
    dry.connect(out);
    const wet = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(ctx, 2.6);
    const verbGain = ctx.createGain();
    verbGain.gain.value = opts.reverb;
    wet.connect(verb).connect(verbGain).connect(out);
    if (opts.echo) {
      const { time, feedback, mix } = opts.echo;
      const delay = ctx.createDelay(2);
      delay.delayTime.value = time;
      const fb = ctx.createGain();
      fb.gain.value = feedback;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 2400;
      const send = ctx.createGain();
      send.gain.value = mix;
      dry.connect(send).connect(delay).connect(tone).connect(fb).connect(delay);
      tone.connect(out);
      tone.connect(verb);
    }
    return { dry, wet };
  }

  // ───────── 爵士 ─────────

  /** 次中音薩克斯風：兩個鋸齒波、跟著力度打開的濾波器、慢慢加深的抖音、起音時往上滑一點、一口氣音 */
  sax(bus: Bus, t: number, midi: number, dur: number, vel = 0.8): void {
    const { ctx } = this;
    const f = freq(midi);
    const end = t + dur;
    const amp = this.env(t, { a: 0.045, peak: 0.16 * vel, sustain: 0.12 * vel, d: 0.12, end, r: 0.09 });

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(1300 + 1700 * vel, t + 0.06);
    filter.frequency.exponentialRampToValueAtTime(1100 + 900 * vel, end + 0.05);
    filter.connect(amp);

    // 抖音：音夠長才出現
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, t);
    vibDepth.gain.linearRampToValueAtTime(0, t + 0.18);
    vibDepth.gain.linearRampToValueAtTime(f * 0.006, t + Math.max(0.2, dur));
    vib.connect(vibDepth);

    for (const [detune, gain] of [
      [-4, 0.5],
      [5, 0.5],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.detune.value = detune;
      // 爵士的「撈音」：從低 40 cents 滑上來
      osc.frequency.setValueAtTime(f * 0.977, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      vibDepth.connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(filter);
      this.run(osc, t, end + 0.12);
    }
    this.run(vib, t, end + 0.12);

    // 氣音
    const breath = this.noiseSource(t, 0.12);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(f * 4, 5000);
    bp.Q.value = 2;
    const bg = this.env(t, { a: 0.01, peak: 0.05 * vel, sustain: 0, d: 0.08, end: t + 0.1, r: 0.02 });
    breath.connect(bp).connect(bg);

    this.out(amp, bus, 0.35);
    this.out(bg, bus, 0.2);
  }

  /** 低音提琴：撥弦，三角波＋正弦波，很快衰減 */
  upright(bus: Bus, t: number, midi: number, dur: number, vel = 0.8): void {
    const { ctx } = this;
    const f = freq(midi);
    const amp = this.env(t, { a: 0.008, peak: 0.42 * vel, sustain: 0.18 * vel, d: 0.18, end: t + dur, r: 0.08 });
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(380, t + 0.25);
    lp.connect(amp);
    for (const [type, gain] of [
      ['triangle', 0.7],
      ['sine', 0.6],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(lp);
      this.run(osc, t, t + dur + 0.1);
    }
    this.out(amp, bus, 0.08);
  }

  /** 電鋼琴（Rhodes）：FM 合成，調變器一開始很亮、很快變圓；chorus 用兩個稍微走音的聲部 */
  epiano(bus: Bus, t: number, midis: number[], dur: number, vel = 0.6): void {
    const { ctx } = this;
    for (const midi of midis) {
      const f = freq(midi);
      const amp = this.env(t, { a: 0.004, peak: 0.07 * vel, sustain: 0.035 * vel, d: 0.5, end: t + dur, r: 0.25 });
      for (const detune of [-6, 6]) {
        const car = ctx.createOscillator();
        car.frequency.value = f;
        car.detune.value = detune;
        const mod = ctx.createOscillator();
        mod.frequency.value = f;
        const index = ctx.createGain();
        index.gain.setValueAtTime(f * 2.2 * vel, t);
        index.gain.exponentialRampToValueAtTime(f * 0.25, t + 0.35);
        mod.connect(index).connect(car.frequency);
        // 金屬感的「叮」：高倍頻的調變，一下子就消失
        const tine = ctx.createOscillator();
        tine.frequency.value = f * 14;
        const tineIdx = ctx.createGain();
        tineIdx.gain.setValueAtTime(f * 0.8 * vel, t);
        tineIdx.gain.exponentialRampToValueAtTime(1, t + 0.06);
        tine.connect(tineIdx).connect(car.frequency);
        car.connect(amp);
        for (const o of [car, mod, tine]) this.run(o, t, t + dur + 0.3);
      }
      this.out(amp, bus, 0.3);
    }
  }

  /** ride 鈸：高通的噪音，加一點金屬泛音 */
  ride(bus: Bus, t: number, vel = 0.5): void {
    const { ctx } = this;
    const src = this.noiseSource(t, 0.9);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const amp = this.env(t, { a: 0.002, peak: 0.07 * vel, sustain: 0, d: 0.75, end: t + 0.8, r: 0.05 });
    src.connect(hp).connect(amp);
    const ping = ctx.createOscillator();
    ping.type = 'square';
    ping.frequency.value = 5180;
    const pg = this.env(t, { a: 0.001, peak: 0.006 * vel, sustain: 0, d: 0.35, end: t + 0.4, r: 0.02 });
    ping.connect(pg);
    this.run(ping, t, t + 0.45);
    this.out(amp, bus, 0.25);
    this.out(pg, bus, 0.25);
  }

  /** 鼓刷：在小鼓上畫圈的沙沙聲 */
  brush(bus: Bus, t: number, dur: number, vel = 0.5): void {
    const { ctx } = this;
    const src = this.noiseSource(t, dur + 0.1);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.linearRampToValueAtTime(4200, t + dur);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.03 * vel, t + dur * 0.6);
    amp.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp).connect(amp);
    this.out(amp, bus, 0.2);
  }

  // ───────── City pop ─────────

  /** 大鼓：正弦波往下掉音高 */
  kick(bus: Bus, t: number, vel = 0.9): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const amp = this.env(t, { a: 0.002, peak: 0.55 * vel, sustain: 0, d: 0.3, end: t + 0.32, r: 0.02 });
    osc.connect(amp);
    this.run(osc, t, t + 0.36);
    this.out(amp, bus, 0);
  }

  /** 小鼓：噪音＋一個短短的鼓皮音 */
  snare(bus: Bus, t: number, vel = 0.8): void {
    const { ctx } = this;
    const src = this.noiseSource(t, 0.25);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    const amp = this.env(t, { a: 0.001, peak: 0.2 * vel, sustain: 0, d: 0.17, end: t + 0.2, r: 0.02 });
    src.connect(hp).connect(amp);
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(220, t);
    body.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const bg = this.env(t, { a: 0.001, peak: 0.16 * vel, sustain: 0, d: 0.09, end: t + 0.1, r: 0.01 });
    body.connect(bg);
    this.run(body, t, t + 0.14);
    this.out(amp, bus, 0.35);
    this.out(bg, bus, 0.2);
  }

  /** 腳踏鈸：open 時尾巴長一點 */
  hat(bus: Bus, t: number, vel = 0.5, open = false): void {
    const { ctx } = this;
    const len = open ? 0.32 : 0.05;
    const src = this.noiseSource(t, len + 0.05);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 8000;
    const amp = this.env(t, { a: 0.001, peak: 0.07 * vel, sustain: 0, d: len, end: t + len, r: 0.01 });
    src.connect(hp).connect(amp);
    this.out(amp, bus, 0.1);
  }

  /** slap 貝斯：方波，濾波器一開始大開、很快收起來，像拇指拍弦 */
  slapBass(bus: Bus, t: number, midi: number, dur: number, vel = 0.8): void {
    const { ctx } = this;
    const f = freq(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 5;
    lp.frequency.setValueAtTime(600 + 2600 * vel, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.16);
    const amp = this.env(t, { a: 0.003, peak: 0.3 * vel, sustain: 0.16 * vel, d: 0.12, end: t + dur, r: 0.04 });
    lp.connect(amp);
    for (const [type, mult, gain] of [
      ['square', 1, 0.45],
      ['sine', 0.5, 0.8],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f * mult * 2;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(lp);
      this.run(osc, t, t + dur + 0.06);
    }
    this.out(amp, bus, 0.04);
  }

  /** 弦樂墊：多個走音的鋸齒波，慢慢浮上來 */
  pad(bus: Bus, t: number, midis: number[], dur: number, vel = 0.5): void {
    const { ctx } = this;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    const amp = this.env(t, { a: 0.6, peak: 0.03 * vel, sustain: 0.03 * vel, d: 0.1, end: t + dur, r: 0.7 });
    lp.connect(amp);
    for (const midi of midis) {
      for (const detune of [-9, 9]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq(midi);
        osc.detune.value = detune;
        osc.connect(lp);
        this.run(osc, t, t + dur + 0.8);
      }
    }
    this.out(amp, bus, 0.6);
  }

  /** 主旋律：方波＋三角波的柔軟合成器，帶抖音，回音交給 bus */
  lead(bus: Bus, t: number, midi: number, dur: number, vel = 0.7): void {
    const { ctx } = this;
    const f = freq(midi);
    const end = t + dur;
    const amp = this.env(t, { a: 0.015, peak: 0.075 * vel, sustain: 0.055 * vel, d: 0.15, end, r: 0.12 });
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(1800, t + 0.3);
    lp.connect(amp);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.6;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, t);
    vibDepth.gain.linearRampToValueAtTime(f * 0.008, t + Math.max(0.25, dur));
    vib.connect(vibDepth);
    for (const [type, gain] of [
      ['square', 0.35],
      ['triangle', 0.8],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      vibDepth.connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(lp);
      this.run(osc, t, end + 0.15);
    }
    this.run(vib, t, end + 0.15);
    this.out(amp, bus, 0.3);
  }

  // ───────── 共用 ─────────

  /** ADSR 包絡，回傳一個 GainNode，聲音接進去就好 */
  private env(
    t: number,
    e: { a: number; peak: number; d: number; sustain: number; end: number; r: number },
  ): GainNode {
    const g = this.ctx.createGain();
    const p = g.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(e.peak, t + e.a);
    p.setTargetAtTime(e.sustain, t + e.a, e.d / 3);
    const end = Math.max(e.end, t + e.a);
    p.setTargetAtTime(0, end, e.r / 3);
    return g;
  }

  private out(node: AudioNode, bus: Bus, send: number): void {
    node.connect(bus.dry);
    if (send > 0) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      node.connect(s).connect(bus.wet);
    }
  }

  private run(src: AudioScheduledSourceNode, start: number, stop: number): void {
    src.start(start);
    src.stop(stop);
  }

  private noiseSource(t: number, dur: number): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    // 每次從不同位置開始，才不會每一下聽起來都一模一樣
    src.start(t, Math.random() * (this.noise.duration - dur - 0.01), dur);
    return src;
  }
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** 殘響：雙聲道、指數衰減的噪音，前面稍微空一點像房間的早期反射 */
function makeImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const x = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 3.2) * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}
