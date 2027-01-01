import { Box3, Vector3 } from 'three';
import { SkyFloor } from './sky-floor';

/** x > 20 是 30 公尺高的山；原點有一棟 10 公尺高的房子；其他是海 */
const floor = new SkyFloor(
  (x) => (x > 20 ? 30 : -Infinity),
  () => -Infinity,
  [new Box3(new Vector3(-3, 0, -3), new Vector3(3, 10, 3))],
);

describe('SkyFloor', () => {
  it('海上、山上、屋頂上各有最低高度；靠近屋子就慢慢往上讓', () => {
    expect(floor.at(-60, 0)).toBeLessThan(5);
    expect(floor.at(30, 0)).toBeGreaterThan(30);
    expect(floor.at(0, 0)).toBeGreaterThan(10);
    expect(floor.at(-7, 0)).toBeGreaterThan(floor.at(-11, 0));
  });

  it('看得到、看不到：中間有山或房子就是擋住了', () => {
    const eye = new Vector3(-20, 5, 0);
    expect(floor.hides(eye, new Vector3(15, 5, 0), 1)).toBe(true);
    expect(floor.hides(eye, new Vector3(15, 5, -30), 1)).toBe(false);
    expect(floor.hides(eye, new Vector3(40, 5, -30), 1)).toBe(true);
  });

  it('隔著房子看東西：鏡頭抬高之後就看得到', () => {
    const eye = new Vector3(-20, 6, 0);
    const target = new Vector3(15, 6, 0);
    const up = floor.lift(eye, target);
    expect(up).toBeGreaterThan(0);
    expect(floor.hides(eye.clone().setY(6 + up), target, 1)).toBe(false);
  });
});
