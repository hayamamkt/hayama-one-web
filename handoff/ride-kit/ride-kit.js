// 騎腳踏車的人和衣服：換裝、換臉、跟著車子動。只收 GLTFLoader 讀好的東西，沒有自己 import three 以外的檔案。
// 用法看 README.md。
import { AnimationMixer, LoopOnce, SRGBColorSpace, TextureLoader, Vector3 } from 'three';

const PARTS = ['hair', 'top', 'bottom', 'socks', 'shoes', 'hat', 'glasses', 'wear'];

/** 人。gltf＝rider_*.glb、catalog＝catalog.json。站在車子的原點、朝 +z，不用自己量坐墊 */
export class Rider {
  constructor(gltf, catalog) {
    this.scene = gltf.scene;
    this.catalog = catalog;
    this.pieces = new Map(); // Hair_Tails、Top_Hood… → 節點
    this.paints = new Map(); // skin、hair、top… → 材質
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; // 骨頭動了範圍沒跟著變，會被誤切掉
      const m = o.material;
      m.toneMapped = false; // 平塗，跟遊戲同色
      const zone = /^outfit_(\w+)$/.exec(m.name);
      if (zone) this.paints.set(zone[1], m);
      if (m.name === 'face') {
        this.face = m;
        m.depthWrite = false;
        m.polygonOffset = true;
        m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
      }
    });
    this.scene.traverse((o) => {
      if (/^(Hair|Top|Bottom|Socks|Shoes|Hat|Face|Wear)_/.test(o.name) && !this.pieces.has(o.name) && !this.pieces.has(o.parent?.name)) this.pieces.set(o.name, o);
    });
    this.mixer = new AnimationMixer(this.scene);
    this.act = {};
    for (const clip of gltf.animations) this.act[clip.name] = this.mixer.clipAction(clip);
    for (const n of ['Ride', 'RideLeft', 'RideRight', 'RideStop']) {
      this.act[n].setLoop(LoopOnce).clampWhenFinished = true;
      this.act[n].play().paused = true;
      this.act[n].setEffectiveWeight(0);
    }
  }

  /** look＝{ top: 3, top_color: 0, … }：catalog.items 裡每一項選第幾個 */
  setOutfit(look) {
    const { items, rules } = this.catalog;
    const opt = (k) => items[k].options[look[k] ?? 0];
    const id = Object.fromEntries(PARTS.map((k) => [k, opt(k).value]));
    if (rules.noBottom.includes(id.top)) id.bottom = ''; // 洋裝：不穿褲子裙子
    const on = new Set(Object.values(id));
    for (const [n, o] of this.pieces) o.visible = on.has(n);
    const paint = (zone, hex) => this.paints.get(zone)?.color.set('#' + hex);
    paint('skin', opt('skin').value);
    paint('hair', opt('hair_color').value);
    for (const k of ['top', 'bottom', 'shoes']) paint(k, opt(k + '_color').value || opt(k).color);
    paint('socks', opt('socks').color);
    this.morph('under_hat', rules.coversHair.includes(id.hat));
    this.morph('snug', id.hair === 'Hair_Buzz');
    this.morph('in_shoes', rules.closedShoes.includes(id.shoes));
    this.morph('under_pants', rules.longPants.includes(id.bottom));
  }

  /** 換臉的貼圖（faces/*.png） */
  async setFace(url) {
    const t = await new TextureLoader().loadAsync(url);
    t.flipY = false;
    t.colorSpace = SRGBColorSpace;
    this.face.map = t;
    this.face.needsUpdate = true;
  }

  /** 眨眼 */
  setBlink(shut) {
    this.face.map.offset.y = shut ? 0.5 : 0;
  }

  morph(name, value) {
    this.scene.traverse((o) => {
      const i = o.morphTargetDictionary?.[name];
      if (i !== undefined) o.morphTargetInfluences[i] = Number(value);
    });
  }

  /** 騎車的姿勢。crank＝曲柄轉到幾弧度、steer＝把手（正＝往左）、stand＝停車撐地 0～1 */
  ride(crank, steer = 0, stand = 0) {
    const t = (((crank / (Math.PI * 2)) % 1) + 1) % 1;
    const turn = Math.max(-1, Math.min(1, steer / this.catalog.ride.steer));
    const w = { Ride: 1 - Math.abs(turn), RideLeft: Math.max(turn, 0), RideRight: Math.max(-turn, 0) };
    for (const n in w) {
      this.act[n].time = t;
      this.act[n].setEffectiveWeight(w[n] * (1 - stand));
    }
    this.act.RideStop.setEffectiveWeight(stand);
    this.mixer.update(0);
  }
}

/** 腳踏車。gltf＝bike_adult.glb 或 bike_kid.glb、info＝catalog.bikes 裡那一台 */
export class RideBike {
  constructor(gltf, info, catalog) {
    this.root = gltf.scene;
    this.info = info;
    this.stopLean = catalog.ride.stopLean;
    this.axis = new Vector3(...catalog.ride.steerAxis).normalize();
    this.part = Object.fromEntries(['Front', 'WheelF', 'WheelR', 'Crank', 'PedalL', 'PedalR', 'Stand'].map((n) => [n, this.root.getObjectByName(n)]));
    this.crank = this.wheel = 0;
  }

  seat(rider) {
    this.rider = rider;
    this.root.add(rider.scene); // 人和車原點一樣，直接放進去就坐好
    this.part.Stand.visible = false;
    this.pose();
  }

  /** 往前騎 distance 公尺；pedaling＝有沒有在踩 */
  roll(distance, pedaling, steer = 0, stand = 0) {
    this.wheel += distance / this.info.wheelRadius;
    if (pedaling) this.crank += (distance / this.info.metresPerTurn) * Math.PI * 2;
    this.pose(steer, stand);
  }

  pose(steer = 0, stand = 0) {
    const p = this.part;
    p.Front.quaternion.setFromAxisAngle(this.axis, steer);
    p.WheelF.rotation.x = p.WheelR.rotation.x = this.wheel;
    // 停車的姿勢是照曲柄轉到 0 做的
    const crank = this.crank * (1 - stand) + Math.round(this.crank / (Math.PI * 2)) * Math.PI * 2 * stand;
    p.Crank.rotation.x = crank;
    p.PedalL.rotation.x = p.PedalR.rotation.x = -crank; // 踏板一直平平的
    this.root.rotation.z = this.stopLean * stand; // 往右邊斜，右腳踩地
    this.rider?.ride(crank, steer, stand);
  }
}
