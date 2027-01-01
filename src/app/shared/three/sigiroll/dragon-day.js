// 龍的一天：蹲塔頂 → 不定時繞島兩三圈，或去海上抓魚 → 晚上回窩睡覺，早上再飛回塔上。
// 用法見 README.md。每一格呼叫 update(dt)；龍的模型是 dragon.glb。
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const ease = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));
const rand = (a, b) => a + Math.random() * (b - a);
const CATCH = { snack: 0.9, grab: 1.35, heave: 1.35, hoist: 1.35 }; // 動作播到第幾秒，兩隻手夾住魚
const SLIP = 3.05; // heave、hoist 播到第幾秒，巨大魚滑掉或抬起來
const TOSS = [1.45, 2]; // snack 播到第幾秒，小魚往上拋、掉進嘴裡
/** 三種魚：放大幾倍、抱著飛和降落的動作；吃的時候第幾秒剩骨頭、丟骨頭、打嗝、嗝多大 */
const FISH = {
  small: { size: 1 },
  big: { size: 1.9, fly: 'haul', land: 'land_fish', eat: 'eat', sec: 9, bone: 4.95, toss: 6.57, burp: 7.6, n: 5, puff: 1 },
  huge: { size: 1, fly: 'tow', land: 'land_huge', eat: 'eat_huge', sec: 15, bites: [3.3, 5.7, 9.6], toss: 11.55, burp: 12.5, n: 22, puff: 2.2 },
};
/** 每個動作的第幾秒出什麼聲音：[秒, 聲音, 大小聲, 快慢高低]。拍翅膀的秒數比翅膀往下揮早一點點 */
const CUES = {
  hungry: [[0.45, 'hungry', 1], [2.96, 'smack', 0.8], [3.34, 'smack', 0.8]],
  takeoff: [[0.1, 'call', 1], [0.67, 'flap', 0.8, 0.9], [1.25, 'flap', 1.2]],
  fly: [[0.35, 'flap', 1]],
  haul: [[0.35, 'flap', 1.1, 0.92]],
  tow: [[0.24, 'heavy', 1]],
  land: [[0.25, 'flap', 0.8], [1.6, 'land', 1]],
  land_fish: [[0.25, 'flap', 0.9, 0.92], [1.6, 'land', 1.1, 0.95]],
  land_huge: [[0.22, 'heavy', 1], [1.6, 'land', 1.5, 0.8]],
  grab: [[1.1, 'whoosh', 1], [1.88, 'heavy', 0.9, 1.1]],
  snack: [[0.7, 'whoosh', 0.8], [1.45, 'flap', 0.8], [1.45, 'whoosh', 0.7, 1.3]],
  heave: [[1.1, 'whoosh', 1.2, 0.85], [1.44, 'heavy', 1], [1.6, 'grunt', 1], [1.96, 'heavy', 1.1], [2.45, 'grunt', 1.1, 1.1], [2.58, 'heavy', 1.2], [3.1, 'oops', 1], [3.62, 'flap', 1]],
  hoist: [[1.1, 'whoosh', 1.2, 0.85], [1.44, 'heavy', 1], [1.6, 'grunt', 1], [1.96, 'heavy', 1.1], [2.45, 'grunt', 1.2, 0.92], [2.58, 'heavy', 1.2], [3.62, 'heavy', 1.1]],
  eat: [[1.26, 'bite', 1], [2.16, 'bite', 1], [3.06, 'bite', 1], [3.96, 'bite', 1], [4.86, 'bite_bone', 1], [5.4, 'smack', 0.9], [6.15, 'gulp', 1], [7.55, 'burp', 1]],
  eat_huge: [[2.05, 'bite', 1.2, 0.85], [2.7, 'smack', 0.8], [3.25, 'bite', 1.2, 0.85], [4.45, 'bite', 1.2, 0.85], [5.65, 'bite_bone', 1.1, 0.9], [6.4, 'smack', 0.9], [8.2, 'bite_bone', 1.2, 0.85], [9.55, 'bite_bone', 1.3, 0.8], [10.75, 'gulp', 1.4, 0.75], [12.4, 'burp_huge', 1.3]],
  sulk: [[2.1, 'sigh', 1]],
  settle: [[0.33, 'flap', 0.6, 0.9]],
  sleep: [[3.9, 'snore', 1]],
  wake: [[0.05, 'yawn', 1], [1.8, 'flap', 0.9]],
};
const MOUTH = new Set(['call', 'smack', 'gulp', 'bite', 'bite_bone', 'burp', 'burp_huge', 'sigh', 'snore', 'yawn', 'grunt', 'oops', 'nope']); // 從嘴巴出來的
const STILL = new Set(['hungry', 'eat', 'eat_huge', 'sulk']); // 待在塔上沒在飛的動作
const TURN_OVER = 1.6; // 翻身幾秒
const ONCE = new Set(['hungry', 'takeoff', 'grab', 'land_fish', 'heave', 'sulk', 'snack', 'hoist', 'land_huge', 'eat_huge', 'land', 'eat', 'settle', 'wake']);

/** 小圖示（泡泡、Zzz、煙、水花）：用畫的，不用另外下載圖 */
function icon(draw, w = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = w;
  draw(c.getContext('2d'), w);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
}
const ICONS = {
  fish: () => icon((g) => {
    g.fillStyle = '#fff'; g.strokeStyle = '#2e2c39'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(64, 52, 56, 42, 0, 0, 7); g.fill(); g.stroke();
    for (const [x, y, r] of [[44, 102, 8], [34, 119, 5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = '#4c93ad';
    g.beginPath(); g.ellipse(58, 52, 28, 16, 0, 0, 7); g.moveTo(80, 52); g.lineTo(103, 34); g.lineTo(98, 52); g.lineTo(103, 70); g.fill();
    g.fillStyle = '#2e2c39'; g.beginPath(); g.arc(42, 48, 4, 0, 7); g.fill();
  }),
  full: () => icon((g, w) => { // 魚＋紅色斜線：今天吃飽了
    g.drawImage(ICONS.fish().map.image, 0, 0, w, w);
    g.strokeStyle = '#e0483e'; g.lineWidth = 9; g.beginPath(); g.moveTo(32, 78); g.lineTo(96, 26); g.stroke();
  }),
  z: () => icon((g) => { g.font = 'bold 104px sans-serif'; g.textAlign = 'center'; g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#3a3648'; g.fillStyle = '#fff'; g.strokeText('Z', 64, 102); g.fillText('Z', 64, 102); }),
  puff: () => icon((g) => { g.fillStyle = '#e9e6ef'; for (const [x, y, r] of [[44, 70, 30], [78, 74, 32], [62, 46, 30]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }),
  drop: () => icon((g) => { g.fillStyle = '#dff4ff'; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.fill(); }),
};

export class DragonDay {
  /**
   * @param gltf  dragon.glb 讀進來的結果
   * @param o.perch / o.nest  塔頂、窩的空物件（sigiroll_tower_perch、sigiroll_nest_bed），要先放進場景
   * @param o.center 繞島的圓心、o.radius 半徑（[東西, 南北] 就是橢圓）、o.height 高度、o.turn 固定往哪邊繞（1 或 -1，不給就看起飛的方向）；
   * @param o.approach 從塔的哪個方向飛回來（水平的單位向量），不給就是塔的正後方；
   * @paramo.sea 抓魚的海面位置（y＝水面），給很多個就隨機挑
   * @param o.isNight () => 現在是不是晚上
   * @param o.fish 遇到 [小魚, 大魚, 巨大魚] 的比例、o.win 巨大魚抓得到的機率（0～1）
   * @param o.rest [最少, 最多] 蹲在塔上休息幾秒
   * @param o.digest 吃過巨大魚，飽幾秒才再去抓魚；不給就是飽到睡一覺
   * @param o.onToss (bone, clink) => 吃完丟骨頭時叫：bone 是已經放進場景的那根，clink(位置, 大小聲) 出落地的聲音；不給就掉下去不見
   * @param o.sound 聲音（dragon-sound.js 的 DragonSound）；不給就安靜
   */
  constructor(gltf, o) {
    this.o = { radius: 60, height: 28, speed: 15, rest: [25, 60], digest: Infinity, fish: [0.5, 0.35, 0.15], win: 0.4, isNight: () => false, center: new THREE.Vector3(), ...o };
    this.job = null;
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.root.add(gltf.scene);
    this.fish = gltf.scene.getObjectByName('dragon_fish');
    this.head = gltf.scene.getObjectByName('head');
    this.eyes = [];
    gltf.scene.traverse((m) => {
      if (!m.isMesh) return;
      if (m.isSkinnedMesh) m.frustumCulled = false; // 動作會超出原本的外框
      if (m.material.name.startsWith('neon')) this.eyes.push(m);
    });
    this.bone = gltf.scene.getObjectByName('dragon_fishbone');
    this.fish.visible = this.bone.visible = false;
    this.held = new THREE.Group(); // 手上的東西包一層，魚整個放大
    this.fish.parent.add(this.held);
    this.held.add(this.fish, this.bone);
    // 巨大魚分成四塊：後半身、前半身、頭、骨頭，吃的時候一塊一塊拿掉
    this.parts = ['back', 'front', 'head', 'bones'].map((n) => gltf.scene.getObjectByName('giant_' + n));
    this.giant = new THREE.Group();
    this.giant.visible = false;
    this.giant.add(...this.parts);
    this.held.add(this.giant);
    this.carry = { normal: this.fish, bone: this.bone };
    this.kind = FISH.small;
    this.full = false; // 吃過巨大魚：消化完（digest）或睡一覺之前都不抓魚
    this.digest = 0;
    this.load = false; // 正被巨大魚拖在水面
    this.heavy = 0; // 拖得多重，0～1
    this.tired = 0; // 抬著巨大魚飛，0～1
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.acts = {};
    for (const c of gltf.animations) {
      const a = (this.acts[c.name] = this.mixer.clipAction(c));
      if (ONCE.has(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    }
    this.fx = [];
    this.mats = {};
    this.place(this.at(this.o.perch));
    this.want = null;
    this.now = false;
    this.rolling = 0;
    this.plan = this.o.isNight() ? this.startAsleep() : this.day();
    this.next();
  }

  // ---- 每一格 ----
  update(dt) {
    dt = Math.min(dt, 0.1);
    this.mixer.update(dt);
    this.t += dt;
    if (this.full && (this.digest -= dt) <= 0) this.full = false;
    if (this.step.run?.(this.t, dt) === true || this.t >= (this.step.sec ?? Infinity)) this.next();
    this.cues();
    this.updateFx(dt);
  }
  /** 動作播到 CUES 寫的那一秒，就出聲音 */
  cues() {
    const now = this.cur.time, last = this.heard;
    this.heard = now;
    for (const [at, name, k, rate] of CUES[this.cur.getClip().name] ?? []) if (now < last ? at > last || at <= now : at > last && at <= now) this.noise(name, k, rate);
  }
  noise(name, k = 1, rate = 1, at = MOUTH.has(name) ? this.mouth() : this.root.position) {
    const stop = this.o.sound?.play(name, at, k, rate);
    if (!MOUTH.has(name)) return;
    this.hush?.(); // 嘴巴一次只出一種聲音：起床打哈欠，打呼就停
    this.hush = stop;
  }
  next() {
    this.t = 0;
    this.step = this.plan.next().value;
    this.step.begin?.();
  }
  /**
   * 'loop' 繞島、'hunt' 抓魚（看運氣）、'small' 'big' 'huge' 指定哪種魚、'win' 'lose' 巨大魚抓到或逃走：蹲在塔上時馬上去做；null 是算了。
   * now：抓魚前不演肚子餓，直接起飛
   */
  ask(what, now = false) { this.want = what; this.now = now; }
  /** 現在在做什麼（照正在播的動作）：'perch' 蹲塔上、'sleep' 睡覺、'busy' 在塔上吃東西或嘆氣、'fly' 在飛 */
  get doing() {
    const name = this.cur?.getClip().name;
    return name === 'perch' || name === 'sleep' ? name : STILL.has(name) ? 'busy' : 'fly';
  }
  /** 睡著被點到：翻個身、打呼大聲一點，不會醒 */
  snore() {
    if (this.doing !== 'sleep' || this.rolling > 0) return;
    this.rolling = TURN_OVER;
    this.noise('snore', 1.6, 0.92);
    for (let k = 0; k < 3; k++) this.puff('z', this.mouth(), 1.1 + k * 0.35, 2.4 + k * 0.4, new THREE.Vector3(0.3 + k * 0.35, 1.1 + k * 0.3, 0.1), 0, 1.3);
  }

  // ---- 劇本 ----
  *day() {
    let hungry = Math.random() < 0.5;
    for (;;) {
      if (this.o.isNight()) { yield* this.night(); continue; }
      const sec = rand(...this.o.rest);
      yield { begin: () => this.play('perch', 0.5), run: (t) => t > sec || !!this.want || this.o.isNight() };
      if (this.o.isNight()) continue;
      const want = this.want, hunt = want ? want !== 'loop' : hungry && !this.full, now = this.now;
      this.want = null;
      this.now = false;
      if (hunt && this.full) { this.say('full', 3); this.noise('nope'); continue; } // 叫牠去也不去
      hungry = !hunt;
      if (hunt) { yield* this.hunt(want, now); this.job = null; }
      else yield this.flight(this.loopPath(want ? 0 : Math.random() < 0.5 ? 1 : 0), 'takeoff', 'land', this.at(this.o.perch).yaw);
    }
  }
  /** 這次去哪裡抓魚：o.sea 可以是一個位置、很多位置（隨機挑，不連續挑同一個），或會回傳位置的函式 */
  spot() {
    const { sea } = this.o;
    if (typeof sea === 'function') return sea();
    if (!Array.isArray(sea)) return sea;
    const rest = sea.length > 1 ? sea.filter((p) => p !== this.sea) : sea;
    return rest[Math.floor(Math.random() * rest.length)];
  }
  *hunt(want, now) {
    const { fish, win } = this.o, sum = fish[0] + fish[1] + fish[2], x = Math.random() * sum;
    const name = want in FISH ? want : want === 'win' || want === 'lose' ? 'huge' : x < fish[0] ? 'small' : x < fish[0] + fish[1] ? 'big' : 'huge';
    const won = want === 'win' || (want !== 'lose' && Math.random() < win);
    const kind = (this.kind = FISH[name]);
    this.job = name; // 現在在抓哪種魚（拍照評語用）：'small' 'big' 'huge'，巨大魚逃走後是 'lost'
    this.held.scale.setScalar(kind.size);
    this.fish = name === 'huge' ? this.giant : this.carry.normal;
    this.bone = name === 'huge' ? this.parts[3] : this.carry.bone;
    this.parts.forEach((o, i) => (o.visible = i < 3));
    this.sea = this.spot();
    if (!now) yield { sec: 4, begin: () => { this.play('hungry', 0.3); this.say('fish', 3.4); } };
    if (name === 'small') { yield* this.snacks(); return; }
    const huge = name === 'huge', path = this.huntPath(), clip = !huge ? 'grab' : won ? 'hoist' : 'heave';
    let drip = 0, caught = false;
    yield this.flight(path, 'takeoff', 'land', this.at(this.o.perch).yaw, (u, dt) => {
      if (this.cur !== this.acts[clip]) return;
      if (!caught) {
        if (!(caught = this.snatch(path, u, clip, huge ? 24 : 12, huge ? 2 : 1.3))) return;
        this.load = huge;
      }
      if (!this.load) return;
      const at = this.fish.getWorldPosition(new THREE.Vector3()).setY(path.water.y);
      if ((drip -= dt) < 0) { drip = 0.22; this.splash(at, 4, 1.1); if (Math.random() < 0.45) this.noise('plip', 1, 0.8, at); } // 魚在水面拍來拍去
      if (this.cur.time < SLIP) return;
      this.load = false;
      this.splash(at, 20, 2);
      this.noise('splash_big', won ? 0.8 : 1, 1, at);
      if (won) return;
      this.job = 'lost';
      this.fish.visible = false;
      const v = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.o.speed * 0.35).setY(2.5);
      this.fall(this.fish, v, path.water.y - 2.6, 0.18);
    }, [{ name: clip, u: path.before(path.catches[0], CATCH[clip] * this.o.speed) }], path.water.y);
    if (huge && !won) {
      let sigh = false;
      yield { sec: 4.5, begin: () => this.play('sulk', 0.3), run: (t) => {
        if (t < 2.3 || sigh) return;
        sigh = true; // 嘆一口氣
        const p = this.mouth(), v = this.at(this.o.perch).fwd;
        for (let k = 0; k < 3; k++) this.puff('puff', p, 0.5 + k * 0.15, 1.5, v.clone().multiplyScalar(1 + k * 0.5).setY(-0.3), 0);
      } };
      return;
    }
    let burp = 0, thrown = false;
    yield { sec: kind.sec, begin: () => this.play(kind.eat, 0.25), run: (t) => {
      if (!thrown && huge) { // 先吃身體（分兩塊），再吃頭，剩骨頭
        kind.bites.forEach((q, i) => (this.parts[i].visible = t < q));
        this.bone.visible = t >= kind.bites[0];
      } else if (!thrown) { this.fish.visible = t < kind.bone; this.bone.visible = t >= kind.bone; } // 咬最後一口，剩骨頭
      if (t > kind.toss && !thrown) { thrown = true; this.toss(); this.fish.visible = false; }
      // 巨大魚的嗝：一直噴、噴很遠
      while (burp < kind.n && t > kind.burp + (huge ? burp * 0.05 : 0)) {
        const v = huge ? this.at(this.o.perch).fwd.clone().multiplyScalar(rand(5, 9)).add(new THREE.Vector3(rand(-1.5, 1.5), rand(0.5, 3), rand(-1.5, 1.5))) : new THREE.Vector3(rand(-0.5, 0.5), 1 + burp * 0.5, rand(0, 0.8));
        this.puff('puff', this.mouth(), kind.puff * (huge ? rand(0.6, 1.3) : 1) + (huge ? 0 : burp * 0.25), huge ? 2.4 : 1.8, v, 0, huge ? 2.4 : 1.6);
        burp++;
      }
    } };
    if (huge) { this.full = true; this.digest = this.o.digest; }
  }
  /** 小魚：在海上繞圈，一隻接一隻撈起來、拋進嘴裡，吃 3～7 隻才回塔 */
  *snacks() {
    const n = 3 + Math.floor(Math.random() * 5), path = this.huntPath(n);
    let caught = false, bite = null;
    this.eaten = 0;
    yield this.flight(path, 'takeoff', 'land', this.at(this.o.perch).yaw, (u) => {
      if (this.cur !== this.acts.snack) return;
      const now = this.cur.time;
      if (now < CATCH.snack) caught = false;
      if (!caught && !(caught = this.snatch(path, u, 'snack', 8, 0.9))) return;
      if (this.fish.visible && now >= TOSS[0]) { // 拋：魚離開手，畫一個彎掉進嘴裡
        this.fish.visible = false;
        bite = this.loose(this.fish);
        bite.from = this.root.worldToLocal(bite.position.clone());
      }
      if (!bite) return;
      const k = clamp((now - TOSS[0]) / (TOSS[1] - TOSS[0]), 0, 1);
      const at = bite.from.clone().lerp(this.root.worldToLocal(this.mouth()), k);
      at.z += 13 * k * (1 - k); // 從脖子前面繞過去，不要穿過臉
      bite.position.copy(this.root.localToWorld(at)).y += 7 * k * (1 - k);
      bite.rotateZ(0.12);
      if (k < 1) return;
      bite.removeFromParent();
      bite = null;
      this.noise('gulp', 0.9, 1.15);
      this.eaten++;
    }, path.catches.map((q) => ({ name: 'snack', u: path.before(q, CATCH.snack * this.o.speed) })));
  }
  /** 動作播到夾住那一刻：魚換到手上，回傳 true；還沒到就讓魚跳過來 */
  snatch(path, u, clip, drops, k) {
    const left = CATCH[clip] - this.cur.time;
    if (left > 0) { this.leap(path, u, left); return false; }
    this.prey?.removeFromParent();
    this.prey = null;
    this.fish.visible = true;
    const at = this.fish.getWorldPosition(new THREE.Vector3()).setY(path.water.y);
    this.splash(at, drops, k);
    this.noise(this.fish === this.giant ? 'splash_big' : clip === 'snack' ? 'plip' : 'splash', clip === 'snack' ? 1.5 : 1, 1, at);
    return true;
  }
  splash(at, n, k) {
    for (let i = 0; i < n; i++) this.puff('drop', at, rand(0.5, 1.2) * k, 1.1 * Math.sqrt(k), new THREE.Vector3(rand(-4, 4), rand(5, 10), rand(-4, 4)).multiplyScalar(Math.sqrt(k)), -14);
  }
  /** 被抓到之前：魚從水裡跳起來，left 秒後剛好跳到兩手中間 */
  leap(path, u, left) {
    if (left > 0.7) return;
    if (!this.prey) {
      this.prey = this.loose(this.fish);
      this.wet = false;
    }
    const p = this.prey, q = new THREE.Quaternion();
    this.fish.updateWorldMatrix(true, false);
    this.fish.matrixWorld.decompose(p.position, q, new THREE.Vector3());
    const side = new THREE.Vector3(-1, 0, 0).applyQuaternion(q).setY(0).normalize(); // 魚頭的方向
    p.position.sub(this.root.position).add(path.getPointAt(Math.min(1, u + (this.o.speed * left) / path.getLength())));
    p.position.addScaledVector(side, -4 * left).y -= 9 * left * left;
    p.quaternion.setFromAxisAngle(new THREE.Vector3().crossVectors(side, UP).normalize(), Math.atan2(18 * left, 4)).multiply(q);
    if (!this.wet && p.position.y > path.water.y - (this.fish === this.giant ? 1.4 : 0.3 * this.held.scale.x)) {
      this.wet = true;
      this.noise('plip', 1, this.fish === this.giant ? 0.7 : 1, p.position);
      for (let k = 0; k < 6; k++) this.puff('drop', p.position, rand(0.35, 0.8), 0.9, new THREE.Vector3(rand(-3, 3), rand(3, 7), rand(-3, 3)), -14);
    }
  }
  *night() {
    const bed = this.at(this.o.nest);
    yield this.flight(this.homePath(this.at(this.o.perch), bed), 'takeoff', 'settle', bed.yaw);
    yield* this.sleep();
  }
  *startAsleep() { this.place(this.at(this.o.nest)); yield* this.sleep(); yield* this.day(); }
  *sleep() {
    let z = 0;
    yield { begin: () => { this.play('sleep', 0.4); this.eyes.forEach((e) => (e.visible = false)); }, run: (t, dt) => {
      if (this.rolling > 0) { // 翻身：往一邊滾過去再滾回來
        this.rolling = Math.max(0, this.rolling - dt);
        this.root.rotation.z = Math.sin((1 - this.rolling / TURN_OVER) * Math.PI * 2) * 0.16;
      }
      if ((z -= dt) < 0) { z = 1.6; this.puff('z', this.mouth(), 0.9, 3, new THREE.Vector3(0.35, 0.9, 0.1), 0, 1.1); }
      return !this.o.isNight();
    } };
    this.rolling = 0;
    this.root.rotation.z = 0;
    this.eyes.forEach((e) => (e.visible = true));
    this.full = false; // 新的一天
    yield this.flight(this.homePath(this.at(this.o.nest), this.at(this.o.perch), true), 'wake', 'land', this.at(this.o.perch).yaw);
  }

  // ---- 飛行路線 ----
  at(obj) {
    obj.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld);
    const f = new THREE.Vector3(0, 0, 1).transformDirection(obj.matrixWorld);
    return { pos, fwd: f, yaw: Math.atan2(f.x, f.z) };
  }
  place({ pos, yaw }) { this.root.position.copy(pos); this.root.rotation.set(0, yaw, 0); this.yaw = yaw; }
  out({ pos, fwd }, up = 4) { return [pos.clone(), pos.clone().addScaledVector(fwd, 9).addScaledVector(UP, up * 0.5), pos.clone().addScaledVector(fwd, 24).addScaledVector(UP, up * 1.6)]; }
  /** 飛回塔上：從 o.approach 那邊進來，停下來時再轉向前面 */
  dock(P) { return this.into(this.o.approach ? { pos: P.pos, fwd: this.o.approach.clone().negate() } : P); }
  into({ pos, fwd }) { return [pos.clone().addScaledVector(fwd, -30).addScaledVector(UP, 7), pos.clone().addScaledVector(fwd, -11).addScaledVector(UP, 3), pos.clone()]; } // 從塔後面飛回來，剛好面向前面
  ring(a, k = 0) {
    const { center: c, radius, height: h } = this.o, [rx, rz] = Array.isArray(radius) ? radius : [radius, radius];
    const r = (rx * rz) / Math.hypot(rz * Math.sin(a), rx * Math.cos(a));
    return new THREE.Vector3(c.x + Math.sin(a) * r, h + Math.sin(k * 1.7) * 3, c.z + Math.cos(a) * r);
  }
  /** 往哪邊繞：1 或 -1。沒指定就挑離開的方向比較順的那一邊 */
  spin(from) {
    if (this.o.turn) return this.o.turn;
    const c = this.o.center, p1 = from.at(-1), p0 = from.at(-2), a = Math.atan2(p1.x - c.x, p1.z - c.z);
    return Math.sign((p1.x - p0.x) * Math.cos(a) - (p1.z - p0.z) * Math.sin(a)) || 1;
  }
  /** 從 from 繞著島走到 to 附近，再多繞 rounds 圈 */
  around(from, to, rounds, dir = this.spin(from)) {
    const c = this.o.center, ang = (p) => Math.atan2(p.x - c.x, p.z - c.z), TAU = Math.PI * 2;
    const a0 = ang(from.at(-1));
    let span = ((ang(to[0]) - a0) * dir) % TAU;
    if (span < 0) span += TAU;
    span += rounds * TAU;
    const s = 0.7, e = span - 0.5, n = Math.max(0, Math.round((e - s) / 0.7));
    return Array.from({ length: e > s ? n + 1 : 0 }, (_, k) => this.ring(a0 + dir * (s + ((e - s) * k) / Math.max(n, 1)), k));
  }
  /** 穿過這些點的路線，再把急轉彎磨圓（越靠近頭尾磨得越少，才停得準） */
  /** 飛過山：每一點至少離地面 14 公尺（頭尾是塔和窩，離端點 35 公尺內漸漸放寬），再把高度磨順，不要突然拉高 */
  liftOverLand(p) {
    const last = p.length - 1, need = p.map((q, i) => {
      const d = Math.min(q.distanceTo(p[0]), q.distanceTo(p[last]));
      const g = this.o.ground(q.x, q.z);
      return g > 0.5 ? g + 14 * clamp(d / 35, 0, 1) : -Infinity;
    });
    let y = p.map((q, i) => Math.max(q.y, need[i]));
    for (let k = 0; k < 4; k++) {
      y = y.map((v, i) => { let t = 0, c = 0; for (let j = Math.max(0, i - 5); j <= Math.min(last, i + 5); j++) { t += y[j]; c++; } return Math.max(t / c, p[i].y, need[i]); });
    }
    return p.map((q, i) => new THREE.Vector3(q.x, i === 0 || i === last ? q.y : y[i], q.z));
  }
  curve(pts) {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    c.arcLengthDivisions = pts.length * 40;
    const n = Math.ceil(c.getLength() / 4);
    let p = c.getSpacedPoints(n);
    for (let k = 0; k < 60; k++) p = p.map((q, i) => {
      const w = clamp((Math.min(i, n - i) - 1) / 9, 0, 1) * 0.5; // 離頭尾越近，磨得越少
      return w ? q.clone().multiplyScalar(1 - w).addScaledVector(p[i - 1], w / 2).addScaledVector(p[i + 1], w / 2) : q;
    });
    if (this.o.ground) p = this.liftOverLand(p);
    const s = new THREE.CatmullRomCurve3(p, false, 'centripetal');
    s.arcLengthDivisions = n * 6;
    return s;
  }
  loopPath(rounds) { const P = this.at(this.o.perch), a = this.out(P), b = this.dock(P); return this.curve([...a, ...this.around(a, b, rounds), ...b]); }
  homePath(A, B, toTower = false) {
    const a = this.out(A, 6);
    // 回窩從開口那邊進去（後面有大石頭）
    const b = toTower ? this.dock(B) : this.into({ pos: B.pos, fwd: B.fwd.clone().negate() });
    return this.curve([...a, ...this.around(a, b, 0), ...b]);
  }
  /** 去海面抓魚再回塔。snacks＝小魚幾隻：在 sea 外面的海上低低繞圈，每隔一段抓一隻 */
  huntPath(snacks = 0) {
    const P = this.at(this.o.perch), a = this.out(P), b = this.dock(P), { center } = this.o, sea = this.sea, GAP = 46;
    const dir = this.spin(a), d = sea.clone().sub(center).setY(0).normalize(), side = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(dir);
    const pt = (f, s, y) => sea.clone().addScaledVector(d, f).addScaledVector(side, s).setY(sea.y + y);
    const go = [pt(-22, -46, 26), pt(-4, -22, 16)], up = [pt(-4, 22, 14), pt(-22, 46, 24)];
    const r = 34, laps = Math.ceil((snacks * GAP) / (r * 5)), ring = Array.from({ length: laps * 10 }, (_, k) => { const q = ((k + 1) / 10) * Math.PI * 2; return pt(r - r * Math.cos(q), r * Math.sin(q), 10); });
    const c = this.curve([...a, ...this.around(a, go, 0, dir), ...go, pt(0, 0, 10), ...ring, ...up, ...this.around(up, b, 0, dir), ...b]);
    const p = c.points, step = Math.max(1, Math.round(GAP / (c.getLength() / (p.length - 1))));
    let best = 1e9, at = 0;
    for (let i = 0; i < p.length * (snacks ? 0.5 : 1); i++) { const q = Math.hypot(p[i].x - sea.x, p[i].z - sea.z); if (q < best - 0.5) { best = q; at = i; } }
    const hits = Array.from({ length: snacks || 1 }, (_, k) => Math.min(at + k * step, p.length - 1)), last = hits.at(-1);
    const y0 = p.map((q) => q.y), low = sea.y + 0.4;
    p.forEach((q, i) => { // 俯衝：貼到水面再拉起來；兩隻小魚中間飛高一點
      const off = i < at ? at - i : i > last ? i - last : 0;
      const w = Math.exp(-((off * 4) ** 2) / 700), wave = off ? 0 : 1.6 * (1 - Math.cos(((i - at) / step) * Math.PI * 2));
      const base = i < at ? y0[at] : i > last ? y0[last] : y0[i];
      q.y = y0[i] + (low + wave - base) * w;
    });
    c.updateArcLengths();
    const lens = c.getLengths(), L = lens.at(-1);
    c.catches = hits.map((i) => lens[Math.round((i / (p.length - 1)) * (lens.length - 1))] / L);
    c.before = (u, dist) => u - dist / L;
    c.water = p[at].clone().setY(sea.y);
    return c;
  }
  /** 沿著路線飛：先播 start 動作離開，最後播 end 動作停好；mids＝飛到 u 時插播的動作，照順序；被巨大魚拖住時貼著 seaY 掙扎 */
  flight(curve, start, end, endYaw, onMove, mids = [], seaY = 0) {
    const L = curve.getLength(), v = this.o.speed, wait = start === 'wake' ? 1.1 : 0.55, ta = 2.2, td = 3.4;
    const T = L / v + ta / 2 + td / 2 + wait;
    const sEnd = this.acts[end].getClip().duration, sStart = this.acts[start].getClip().duration;
    const dist = (t) => {
      t = clamp(t - wait, 0, T - wait);
      const left = T - wait - t;
      return t < ta ? (v * t * t) / (2 * ta) : left < td ? L - (v * left * left) / (2 * td) : v * (t - ta / 2);
    };
    const y0 = this.root.rotation.y;
    let yaw = this.yaw, roll = 0, pitch = 0, mode = start, swap = sStart, turn = null, now = 0, since = 0;
    return {
      begin: () => this.play(start, 0.25),
      run: (t, dt) => {
        since = this.load ? since + dt : since;
        this.heavy += ((this.load ? 1 : 0) - this.heavy) * Math.min(1, dt * (this.load ? 6 : 3)); // 魚滑掉後慢慢恢復
        const tow = this.fish.visible && this.kind === FISH.huge && !this.load ? clamp((T - now - sEnd - 0.5) / 2, 0, 1) : 0; // 快到家時慢慢恢復
        this.tired += (tow - this.tired) * Math.min(1, dt * 2);
        now += dt * (1 - 0.6 * this.heavy) * (1 - 0.3 * this.tired);
        const h = this.heavy;
        const u = clamp(dist(now) / L, 0, 1), tan = curve.getTangentAt(u);
        curve.getPointAt(u, this.root.position);
        // 拚命往上拉，拉起來一點又沉回水面
        if (h > 0.001) this.root.position.y += (seaY + 0.4 + 1.3 * Math.sin(Math.PI * clamp(since / 1.7, 0, 1)) - this.root.position.y) * h;
        this.root.position.y += this.tired * (0.35 * Math.sin((t * Math.PI * 2) / 1.2) - 0.3); // 抬著巨大魚：一沉一沉的
        const inn = ease((t - wait) / 1.6), left = T - now, stop = ease(1 - left / Math.max(sEnd, 0.1));
        let to = Math.atan2(tan.x, tan.z);
        to = y0 + wrap(to - y0) * inn;
        if (stop > 0) { // 停下來時慢慢轉到該面對的方向（認定一邊轉，不會中途換邊）
          const q = wrap(endYaw - to);
          turn = turn === null ? q : turn + wrap(q - turn);
          to += turn * stop;
        }
        const dy = stop > 0 ? wrap(to - yaw) : clamp(wrap(to - yaw), -1.6 * dt, 1.6 * dt);
        yaw += dy;
        roll += (clamp((-dy / Math.max(dt, 1e-3)) * 0.9, -0.75, 0.75) * inn * (1 - stop) - roll) * Math.min(1, dt * 2.5); // 轉彎時身體往內側斜
        pitch += (-Math.asin(clamp(tan.y, -1, 1)) * 0.75 * inn * (1 - stop) - pitch) * Math.min(1, dt * 5);
        this.root.rotation.set(pitch - 0.1 * h, yaw, roll);
        this.yaw = yaw;
        if (mode !== end && left <= sEnd) { mode = end; this.play(end === 'land' && end === 'land' && this.fish.visible ? this.kind.land : end, 0.3); }
        else if (mids.length && u >= mids[0].u) {
          this.play((mode = mids.shift().name), 0.35);
          swap = t + this.acts[mode].getClip().duration;
        } else if (mode !== end && t > swap) { // 拍幾下、滑一段；往上飛的時候一直拍
          mode = this.fish.visible ? this.kind.fly : mode === 'fly' && tan.y < 0.12 ? 'glide' : 'fly';
          swap = t + (mode === 'fly' ? rand(2.8, 5.6) : rand(2, 4));
          this.play(mode, 0.45);
        }
        onMove?.(u, dt);
        if (now < T) return false;
        this.root.rotation.set(0, endYaw, 0);
        this.yaw = endYaw;
        return true;
      },
    };
  }
  /** 不動的龍（減少動態效果時用）：白天蹲塔上，晚上睡窩裡 */
  pose(night) {
    this.place(this.at(night ? this.o.nest : this.o.perch));
    this.mixer.stopAllAction();
    this.cur = this.acts[night ? 'sleep' : 'perch'].reset().play();
    this.eyes.forEach((e) => (e.visible = !night));
    this.mixer.update(0);
  }
  play(name, fade) {
    const a = this.acts[name];
    if (a === this.cur) return;
    a.reset().play();
    if (this.cur) a.crossFadeFrom(this.cur, fade, false);
    this.cur = a;
    this.heard = -1;
  }

  // ---- 小圖示 ----
  mouth() { return this.head.localToWorld(new THREE.Vector3(0, 1.1, 0)); }
  sprite(kind, size) {
    const s = new THREE.Sprite((this.mats[kind] ??= ICONS[kind]()).clone());
    s.scale.setScalar(size);
    this.root.parent?.add(s);
    return s;
  }
  puff(kind, from, size, life, vel, g, grow = 1.6) {
    const s = this.sprite(kind, size);
    s.position.copy(from);
    this.fx.push({ s, life, t: 0, run: (f, dt) => { f.s.position.addScaledVector(vel, dt); vel.y += g * dt; f.s.scale.setScalar(size * (1 + ((grow - 1) * f.t) / life)); f.s.material.opacity = Math.min(1, (3 * (life - f.t)) / life); } });
  }
  say(kind, life) {
    const s = this.sprite(kind, 0.01);
    this.fx.push({ s, life, t: 0, run: (f) => { f.s.position.copy(this.root.position).add(new THREE.Vector3(2.4, 9.6, 1)); f.s.scale.setScalar(3.2 * ease(f.t * 4) * ease((life - f.t) * 4) + 0.01); } });
  }
  /** 把吃完的魚骨頭往塔下丟 */
  toss() {
    this.bone.visible = false;
    const rate = this.fish === this.giant ? 0.75 : 1;
    if (this.o.onToss) return this.o.onToss(this.loose(this.bone), (p, k) => this.noise('bones', k, rate, p)); // 塔底下有骨堆：交給它接著演
    const { fwd, pos } = this.at(this.o.perch);
    this.fall(this.bone, fwd.clone().multiplyScalar(5).setY(6), pos.y - 11.3, 1, (p) => this.noise('bones', 1.6, rate, p));
  }
  /** 複製一份手上的東西，放到場景裡同一個位置 */
  loose(obj) {
    const s = obj.clone();
    obj.updateWorldMatrix(true, false);
    obj.matrixWorld.decompose(s.position, s.quaternion, s.scale);
    s.visible = true;
    this.root.parent?.add(s);
    return s;
  }
  /** 手上的東西掉出去：從現在的位置用速度 v 飛出去，掉到高度 y 就不見 */
  fall(obj, v, y, spin = 1, hit) {
    const s = this.loose(obj);
    this.fx.push({ s, life: 5, t: 0, run: (f, dt) => {
      v.y -= 16 * dt; s.position.addScaledVector(v, dt); s.rotateY(7 * dt * spin); s.rotateX(4 * dt * spin);
      if (s.position.y < y) { f.t = f.life; hit?.(s.position); }
    } });
  }
  updateFx(dt) {
    this.fx = this.fx.filter((f) => {
      f.t += dt;
      if (f.t < f.life) { f.run(f, dt); return true; }
      f.s.removeFromParent();
      if (f.s.isSprite) f.s.material.dispose();
      return false;
    });
  }
}

function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
