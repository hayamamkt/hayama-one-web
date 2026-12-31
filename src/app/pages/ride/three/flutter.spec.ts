import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Flutter } from './flutter';

/** 用固定的速度（公尺／秒，正的是往前）走幾秒，回傳最後的樣子 */
function go(flutter: Flutter, body: Object3D, speed: number, seconds: number, dt = 1 / 60) {
  let flap = flutter.update(body, dt);
  for (let t = 0; t < seconds; t += dt) {
    body.translateZ(speed * dt);
    flap = flutter.update(body, dt);
  }
  return flap;
}

describe('披風', () => {
  it('騎越快飄越高，最高就是 1', () => {
    const at = [0, 2, 6.5, 13, 20].map((v) => go(new Flutter(), new Object3D(), v, 5).fly);
    expect(at[0]).toBe(0);
    for (let i = 1; i < 4; i++) expect(at[i]).toBeGreaterThan(at[i - 1] + 0.1);
    expect(at[3]).toBeCloseTo(1, 2);
    expect(at[4]).toBeLessThanOrEqual(1);
  });

  it('朝哪個方向騎都一樣，倒退就不飄', () => {
    const body = new Object3D();
    body.rotation.y = 2.3;
    expect(go(new Flutter(), body, 13, 5).fly).toBeCloseTo(1, 2);
    expect(go(new Flutter(), body, -3, 5).fly).toBe(0);
  });

  it('停下來會慢慢垂回去，完全不動', () => {
    const flutter = new Flutter();
    const body = new Object3D();
    go(flutter, body, 13, 5);
    expect(go(flutter, body, 0, 0.3).fly).toBeGreaterThan(0.3);
    const { fly, waveA, waveB } = go(flutter, body, 0, 5);
    expect([fly, Math.abs(waveA), Math.abs(waveB)]).toEqual([0, 0, 0]);
  });

  it('被搬到別的地方不算在騎', () => {
    const flutter = new Flutter();
    const body = new Object3D();
    flutter.update(body, 1 / 60);
    body.position.z = 50;
    expect(flutter.update(body, 1 / 60).fly).toBe(0);
  });
});
