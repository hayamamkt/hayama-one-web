import { AnimationClip, NumberKeyframeTrack, Object3D, Vector3 } from 'three';
import { Walker, type WalkerPath } from './walker';

const PATH: WalkerPath = { at: [5, 1, -3], r: 3, park: [3.7, -8.3], post: [2, -8.6] };
const DT = 1 / 60;

/** 假的模型：六段空動畫、四個輪子 */
function model(): Object3D {
  const root = new Object3D();
  for (const side of ['FL', 'FR', 'BL', 'BR']) {
    const wheel = new Object3D();
    wheel.name = `Wheel${side}`;
    root.add(wheel);
  }
  root.animations = ['idle', 'walk', 'to_wheels', 'roll', 'roll_free', 'to_feet'].map(
    (name) => new AnimationClip(name, 1.8, [new NumberKeyframeTrack('.visible', [0, 1.8], [1, 1])]),
  );
  return root;
}

describe('街機小螃蟹', () => {
  it('一直待在圈圈上、臉朝前進的方向；爬和滑都會輪到，滑的時候輪子才轉', () => {
    const root = model();
    const wheel = root.getObjectByName('WheelFL')!;
    const center = new Vector3(5, 1, -3);
    const walker = new Walker(root, PATH);
    let [walked, rolled, still] = [0, 0, 0];
    for (let i = 0; i < 60 * 120; i++) {
      const before = root.position.clone();
      const spin = wheel.rotation.x;
      walker.update(DT);
      const step = root.position.clone().sub(before);
      expect(root.position.distanceTo(center)).toBeCloseTo(3, 5);
      expect(root.position.y).toBeCloseTo(1, 5);
      const far = step.length();
      if (far < 1e-6) {
        still++;
        continue;
      }
      const ahead = new Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
      expect(ahead.dot(step.normalize())).toBeGreaterThan(0.99);
      if (wheel.rotation.x === spin) walked += far;
      else {
        rolled += far;
        // 放大 2 倍、輪子半徑 0.125：滾過的弧長跟走的距離一樣
        expect((wheel.rotation.x - spin) * 0.125 * 2).toBeCloseTo(far, 3);
      }
    }
    expect(still).toBeGreaterThan(0);
    expect(walked).toBeGreaterThan(5);
    expect(rolled).toBeGreaterThan(walked);
  });

  it('天黑滑回去倒車停好、充電；天亮走出來繼續繞圈。一路上不瞬間移動', () => {
    const root = model();
    const walker = new Walker(root, PATH);
    const cable = walker.objects[1].children.at(-1)!;
    const run = (seconds: number) => {
      for (let i = 0; i < seconds / DT; i++) {
        const [before, yaw] = [root.position.clone(), root.rotation.y];
        walker.update(DT);
        expect(root.position.distanceTo(before)).toBeLessThan(0.06);
        expect(Math.cos(root.rotation.y - yaw)).toBeGreaterThan(0.99);
      }
    };
    // 什麼時候天黑都停得好（在休息、在爬、在滑、在變形）
    for (const day of [1, 9, 17, 22.5, 31, 40]) {
      run(day);
      walker.setNight(true);
      run(45);
      expect(root.position.x).toBeCloseTo(3.7, 2);
      expect(root.position.z).toBeCloseTo(-8.3, 2);
      expect(Math.cos(root.rotation.y)).toBeCloseTo(1, 3); // 車頭朝 +z
      expect(cable.visible).toBe(true);
      walker.setNight(false);
      run(12);
      expect(cable.visible).toBe(false);
      expect(root.position.distanceTo(new Vector3(...PATH.at))).toBeCloseTo(3, 5);
    }
  });

  it('一載入就是晚上、或減少動態時換日夜：直接就定位', () => {
    const root = model();
    const walker = new Walker(root, PATH, true);
    expect(root.position.z).toBeCloseTo(-8.3, 5);
    walker.setNight(false, true);
    expect(root.position.distanceTo(new Vector3(...PATH.at))).toBeCloseTo(3, 5);
  });
});
