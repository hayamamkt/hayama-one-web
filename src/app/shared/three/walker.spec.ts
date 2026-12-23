import { AnimationClip, NumberKeyframeTrack, Object3D, Vector3 } from 'three';
import { Walker } from './walker';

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
    const walker = new Walker(root, { at: [5, 1, -3], r: 3 });
    const dt = 1 / 60;
    let [walked, rolled, still] = [0, 0, 0];
    for (let i = 0; i < 60 * 120; i++) {
      const before = root.position.clone();
      const spin = wheel.rotation.x;
      walker.update(dt);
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
});
