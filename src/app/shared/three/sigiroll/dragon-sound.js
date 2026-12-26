// 龍的聲音：全部用算的，不用下載音檔。每個聲音第一次要用時才算，算一次就留著。
// const sound = new DragonSound(camera); new DragonDay(gltf, { ..., sound }); 使用者點過畫面後呼叫 sound.unlock()
const SR = 24000, TAU = Math.PI * 2;
const mix = (a, b, k) => a + (b - a) * k;
const sm = (a, b, x) => ((x = Math.min(1, Math.max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));
/** 照著 [秒, 值] 的點連成的曲線 */
const line = (...p) => (t) => { let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; return mix(p[i][1], p[i + 1][1], sm(p[i][0], p[i + 1][0], t)); };
const make = (sec, f) => { const o = new Float32Array(Math.ceil(sec * SR)); for (let i = 0; i < o.length; i++) o[i] = f(i / SR, i); return o; };
const sum = (sec, ...parts) => { const o = new Float32Array(Math.ceil(sec * SR)); for (const [b, at = 0, g = 1] of parts) for (let i = 0, k = Math.round(at * SR); i < b.length && k + i < o.length; i++) o[k + i] += b[i] * g; return o; };
/** 會變的濾波器：fc 可以是數字或 秒→頻率。kind：0 低頻、1 中間那段、2 高頻 */
function filt(x, fc, q, kind) {
  const o = new Float32Array(x.length), f = typeof fc === 'function' ? fc : () => fc;
  let a = 0, b = 0, g = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) g = Math.tan((Math.PI * Math.min(f(i / SR), SR * 0.45)) / SR);
    const k = 1 / q, h = (x[i] - (g + k) * a - b) / (1 + g * (g + k)), m = a + g * h, l = b + g * m;
    a = m + g * h; b = l + g * m;
    o[i] = kind === 0 ? l : kind === 1 ? m * k : h;
  }
  return o;
}
const noise = (sec, env = () => 1) => make(sec, (t) => (Math.random() * 2 - 1) * env(t));
/** 喉嚨的聲音：f0 音高、jit 沙啞程度、breath 氣音 */
function throat(sec, f0, env, jit = 0.05, breath = 0.15) {
  let ph = 0, w = 1, amp = 1;
  return make(sec, (t) => {
    ph += (f0(t) * w) / SR;
    if (ph >= 1) { ph -= 1; w = 1 + (Math.random() - 0.5) * 2 * jit; amp = 1 - Math.random() * jit * 3; }
    const pulse = ph < 0.55 ? Math.sin((Math.PI * ph) / 0.55) ** 2 * 1.6 - 0.44 : -0.44;
    return (pulse * amp + (Math.random() * 2 - 1) * breath) * env(t);
  });
}
/** 嘴巴的形狀：幾個共鳴 [頻率, 尖不尖, 大小] */
const vowel = (x, ...F) => { const o = new Float32Array(x.length); for (const [f, q, g] of F) { const y = filt(x, f, q, 1); for (let i = 0; i < o.length; i++) o[i] += y[i] * g; } return o; };
/** 一點點空間感 */
function room(x, sec, wet) {
  const o = new Float32Array(x.length + Math.round(sec * SR));
  o.set(x);
  for (const [d, g] of [[0.031, 0.75], [0.043, 0.72], [0.059, 0.68]]) {
    const n = Math.round(d * SR), y = new Float32Array(o.length);
    let lp = 0;
    for (let i = n; i < o.length; i++) { lp += ((i - n < x.length ? x[i - n] : 0) + y[i - n] * g - lp) * 0.45; y[i] = lp; }
    for (let i = 0; i < o.length; i++) o[i] += y[i] * wet;
  }
  return o;
}
/** 收尾：音量拉到 peak，太大的地方壓圓，頭尾淡掉才不會「啪」一聲 */
function done(x, peak) {
  let m = 1e-6, dc = 0;
  for (let i = 0; i < x.length; i++) { dc += (x[i] - dc) * 0.004; x[i] -= dc; m = Math.max(m, Math.abs(x[i])); }
  const n = x.length, a = 0.003 * SR, b = 0.03 * SR;
  for (let i = 0; i < n; i++) x[i] = (Math.tanh((x[i] / m) * 1.6) / Math.tanh(1.6)) * peak * Math.min(1, i / a, (n - 1 - i) / b);
  return x;
}
const drop = (f, sec = 0.09) => { let p = 0; return make(sec, (t) => { p += (f * (1 + (t / sec) * 0.9)) / SR; return Math.sin(TAU * p) * Math.exp(-t * 38); }); };
const tick = (f, d) => make(0.16, (t) => (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f * 2.32 * t) + 0.3 * Math.sin(TAU * f * 3.9 * t)) * Math.exp(-t * d));
const thump = (f, d, sec = 0.4) => { let p = 0; return make(sec, (t) => { p += (f * (1 + 1.4 * Math.exp(-t * 30))) / SR; return Math.sin(TAU * p) * Math.exp(-t * d); }); };
const water = (sec, lo, hi, d) => { // 水花：嘩一聲，後面跟著小水珠
  const e = (t) => sm(0, 0.02, t) * Math.exp(-t * d), a = filt(noise(sec, e), (t) => mix(hi, lo, sm(0, sec * 0.6, t)), 0.8, 1), p = [[a, 0, 1.3], [thump(lo * 0.13, 11), 0, 0.5]];
  for (let i = 0, n = Math.round(sec * 14); i < n; i++) p.push([drop(500 + Math.random() * 1500), 0.08 + Math.random() ** 1.5 * (sec - 0.2), 0.1 + Math.random() * 0.12]);
  return sum(sec, ...p);
};
const crunch = (bone) => { // 咬：下巴合起來＋碎碎的小聲音
  const p = [[thump(95, 18, 0.3), 0, 0.8]];
  for (let i = 0; i < 9; i++) p.push([filt(noise(0.03, (t) => Math.exp(-t * 160)), 900 + Math.random() * (bone ? 3800 : 1500), 2, 1), Math.random() ** 1.6 * 0.17, 0.9]);
  if (bone) for (let i = 0; i < 3; i++) p.push([tick(1100 + Math.random() * 900, 60), 0.02 + i * 0.05, 0.3]);
  return sum(0.32, ...p);
};

/** 名字 → [怎麼算, 大小聲] */
const SOUNDS = {
  flap: [() => { const e = line([0, 0], [0.13, 1], [0.24, 0.5], [0.5, 0]); return sum(0.52, [filt(noise(0.52, e), line([0, 260], [0.13, 720], [0.5, 190]), 0.7, 0), 0, 1], [thump(48, 12), 0.09, 0.35]); }, 0.5],
  heavy: [() => { const e = line([0, 0], [0.16, 1], [0.3, 0.6], [0.66, 0]); return sum(0.68, [filt(noise(0.68, e), line([0, 200], [0.16, 560], [0.66, 140]), 0.8, 0), 0, 1], [thump(40, 9, 0.5), 0.1, 0.6]); }, 0.65],
  land: [() => { const p = [[thump(62, 14), 0, 1], [filt(noise(0.2, (t) => Math.exp(-t * 26)), 480, 0.8, 0), 0, 0.7]]; for (let i = 0; i < 4; i++) p.push([tick(1500 + i * 210, 75), 0.03 + i * 0.035, 0.14]); return sum(0.45, ...p); }, 0.6],
  whoosh: [() => filt(noise(0.32, line([0, 0], [0.12, 1], [0.32, 0])), line([0, 500], [0.14, 1700], [0.32, 700]), 1.1, 1), 0.28],
  plip: [() => water(0.45, 700, 2400, 11), 0.32],
  splash: [() => water(1.0, 480, 2600, 5.5), 0.55],
  splash_big: [() => room(water(1.7, 300, 2100, 3), 0.4, 0.25), 0.85],
  bite: [() => crunch(false), 0.6],
  bite_bone: [() => crunch(true), 0.65],
  gulp: [() => { let p = 0; const f = line([0, 170], [0.1, 420], [0.17, 230], [0.32, 110]), e = line([0, 0], [0.05, 1], [0.13, 0.5], [0.19, 0.9], [0.34, 0]); return filt(make(0.36, (t) => { p += f(t) / SR; return (Math.sin(TAU * p) + 0.35 * Math.sin(TAU * 2 * p)) * e(t); }), 900, 0.8, 0); }, 0.5],
  smack: [() => sum(0.16, [filt(noise(0.05, (t) => Math.exp(-t * 90)), 1500, 2, 1), 0, 1], [drop(330, 0.1), 0.025, 0.7]), 0.3],
  hungry: [() => { // 肚子咕嚕咕嚕：音高慢慢爬、一顆一顆的泡泡
    let p = 0, w = 0; const f = line([0, 95], [0.45, 150], [0.8, 105], [1.25, 185], [1.7, 80]), e = line([0, 0], [0.2, 1], [0.62, 0.35], [1.05, 1], [1.7, 0]);
    const a = make(1.75, (t) => { w += (9 + 5 * Math.sin(TAU * 0.9 * t)) / SR; p += (f(t) * (1 + 0.28 * Math.sin(TAU * w))) / SR; return (Math.sin(TAU * p) + 0.5 * Math.sin(TAU * 2 * p) + 0.25 * Math.sin(TAU * 3 * p)) * e(t) * (0.55 + 0.45 * Math.sin(TAU * w + 1)); });
    return filt(a, 750, 0.8, 0);
  }, 0.55],
  call: [() => { // 出門叫一聲
    const x = throat(1.05, line([0, 120], [0.28, 215], [0.6, 180], [1.05, 95]), line([0, 0], [0.12, 1], [0.6, 0.8], [1.05, 0]), 0.09, 0.22);
    return room(vowel(x, [line([0, 380], [0.3, 720], [1.05, 420]), 4, 1], [line([0, 900], [0.3, 1250], [1.05, 850]), 6, 0.6], [2500, 6, 0.3], [170, 1, 0.5]), 0.5, 0.22);
  }, 0.7],
  grunt: [() => vowel(throat(0.5, line([0, 105], [0.12, 150], [0.5, 88]), line([0, 0], [0.05, 1], [0.3, 0.7], [0.5, 0]), 0.14, 0.3), [420, 4, 1], [980, 6, 0.5], [2200, 5, 0.2], [150, 1, 0.5]), 0.6],
  oops: [() => room(vowel(throat(0.62, line([0, 190], [0.16, 330], [0.62, 140]), line([0, 0], [0.05, 1], [0.35, 0.8], [0.62, 0]), 0.05, 0.15), [line([0, 500], [0.18, 800], [0.62, 420]), 4, 1], [line([0, 1000], [0.62, 900]), 6, 0.6], [2700, 6, 0.3]), 0.3, 0.2), 0.65],
  nope: [() => { const h = (f) => vowel(throat(0.24, line([0, f], [0.24, f * 0.82]), line([0, 0], [0.04, 1], [0.24, 0]), 0.04, 0.1), [260, 3, 1], [900, 6, 0.2]); return sum(0.62, [h(165), 0], [h(125), 0.3]); }, 0.5],
  sigh: [() => { const e = line([0, 0], [0.25, 1], [1.5, 0]); return sum(1.55, [vowel(noise(1.55, e), [line([0, 900], [1.5, 420]), 2, 1], [line([0, 1900], [1.5, 1100]), 3, 0.5]), 0, 1], [vowel(throat(1.3, line([0, 165], [1.3, 82]), line([0, 0], [0.2, 1], [1.3, 0]), 0.05, 0), [420, 3, 1], [900, 5, 0.3]), 0.05, 0.6]); }, 0.5],
  burp: [() => vowel(throat(0.55, line([0, 62], [0.15, 92], [0.55, 58]), line([0, 0], [0.03, 1], [0.35, 0.8], [0.55, 0]), 0.3, 0.12), [line([0, 340], [0.2, 620], [0.55, 380]), 4, 1], [1050, 5, 0.45], [2300, 5, 0.15], [130, 1, 0.4]), 0.65],
  burp_huge: [() => { // 超大嗝：低低的開始、嘴巴越張越大、抖很久
    const x = throat(2.1, (t) => line([0, 46], [0.35, 78], [1.1, 62], [2.1, 38])(t) * (1 + 0.08 * Math.sin(TAU * 7 * t)), line([0, 0], [0.06, 1], [1.4, 0.9], [2.1, 0]), 0.34, 0.16);
    return room(vowel(x, [line([0, 300], [0.5, 720], [1.4, 600], [2.1, 320]), 3.5, 1], [line([0, 800], [0.5, 1200], [2.1, 850]), 5, 0.55], [2400, 5, 0.2], [100, 1, 0.7]), 0.9, 0.4);
  }, 1],
  bones: [() => { const p = []; for (let i = 0, t = 0; i < 9; i++) { p.push([tick(750 + Math.random() * 1300, 45 + i * 4), t, 0.9 * 0.82 ** i]); t += 0.12 * 0.86 ** i * (0.6 + Math.random() * 0.8); } return sum(1.0, ...p); }, 0.5],
  snore: [() => { // 打呼：吸氣呼嚕嚕，吐氣咻～
    const rat = (t) => 0.35 + 0.65 * Math.max(0, Math.sin(TAU * (24 + 4 * t) * t)) ** 2, e = line([0, 0], [0.7, 1], [1.7, 0]), out = line([0, 0], [0.5, 1], [1.8, 0]);
    let p = 0; const w = line([0, 620], [0.5, 760], [1.8, 480]);
    return sum(4.2, [vowel(noise(1.75, (t) => e(t) * rat(t)), [260, 3, 1], [620, 4, 0.5], [1500, 3, 0.15]), 0, 1], [filt(noise(1.85, out), line([0, 900], [1.8, 500]), 1.2, 1), 2.2, 0.28], [make(1.85, (t) => { p += w(t) / SR; return Math.sin(TAU * p) * out(t); }), 2.2, 0.05]);
  }, 0.42],
  yawn: [() => room(vowel(throat(1.7, line([0, 125], [0.5, 205], [1.1, 170], [1.7, 80]), line([0, 0], [0.5, 1], [1.1, 0.8], [1.7, 0]), 0.05, 0.4), [line([0, 320], [0.6, 760], [1.7, 380]), 3, 1], [line([0, 1500], [0.6, 1150], [1.7, 800]), 5, 0.5], [2600, 5, 0.2]), 0.3, 0.15), 0.5],
};
/** 算出一個聲音（-1～1 的數字）；測試時也用這個 */
export const synth = (name) => done(SOUNDS[name][0](), SOUNDS[name][1]);
export const NAMES = Object.keys(SOUNDS), RATE = SR;

export class DragonSound {
  /** @param camera 用來算遠近和左右 @param o.volume 0～1、o.near 這麼近以內最大聲（公尺）
   * @param o.out 網站的總音量（GainNode）：龍的聲音接到這裡，網站調音量、靜音時龍也一起；不給就自己直接出聲 */
  constructor(camera, o = {}) {
    this.camera = camera;
    this.near = o.near ?? 24;
    this.volume = o.volume ?? 0.5; // 比音樂小一點，當背景
    this.muted = false;
    this.to = o.out;
    this.buf = {};
  }
  /** 瀏覽器規定：使用者點過畫面才能出聲。在點擊事件裡呼叫 */
  unlock() {
    if (!this.ctx) {
      const C = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!this.to && !C) return;
      this.ctx = this.to?.context ?? new C();
      this.out = this.ctx.createGain();
      const lim = this.ctx.createDynamicsCompressor(); // 很多聲音疊在一起時，不要爆音
      this.out.connect(lim).connect(this.to ?? this.ctx.destination);
      this.set();
      const todo = [...NAMES], step = () => { const n = todo.shift(); if (n) { this.get(n); setTimeout(step, 30); } }; // 有空時先算好，用到才不會卡
      setTimeout(step, 200);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }
  set(volume = this.volume, muted = this.muted) {
    this.volume = volume; this.muted = muted;
    this.out?.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.03);
  }
  get(name) {
    if (!this.buf[name]) { const d = synth(name); (this.buf[name] = this.ctx.createBuffer(1, d.length, SR)).copyToChannel(d, 0); }
    return this.buf[name];
  }
  /** 在 at（世界座標）播一個聲音；k 大小聲、rate 快慢高低。回傳一個函式，呼叫就提早停 */
  play(name, at, k = 1, rate = 1) {
    if (this.muted || this.ctx?.state !== 'running') return;
    const e = this.camera.matrixWorld.elements, x = at.x - e[12], y = at.y - e[13], z = at.z - e[14], far = Math.hypot(x, y, z);
    const g = k * (this.near / Math.max(this.near, far)) ** 1.2;
    if (g < 0.02) return; // 太遠，聽不到就不播
    const s = this.ctx.createBufferSource(), v = this.ctx.createGain(), p = this.ctx.createStereoPanner?.(), air = this.ctx.createBiquadFilter();
    s.buffer = this.get(name);
    s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); // 每次有一點點不一樣
    v.gain.value = g;
    air.type = 'lowpass'; air.frequency.value = Math.max(1200, 11000 * (this.near / Math.max(this.near, far))); // 遠的聲音悶一點
    s.connect(air).connect(v);
    if (p) { p.pan.value = Math.max(-0.7, Math.min(0.7, ((x * e[0] + y * e[1] + z * e[2]) / Math.max(far, 1)) * 0.9)); v.connect(p).connect(this.out); } else v.connect(this.out);
    s.start();
    return () => { v.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); s.stop(this.ctx.currentTime + 0.4); };
  }
}
