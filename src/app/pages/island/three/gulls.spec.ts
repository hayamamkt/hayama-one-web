import { BoxGeometry, Mesh, Object3D } from 'three';
import { Gulls } from './gulls';

describe('海鷗的路線', () => {
  const dock: [number, number] = [-37.6, 54.5];
  /** 每 0.1 秒一格，飛 seconds 秒，每格叫一次 look */
  const fly = (gulls: Gulls, seconds: number, look: () => void) => {
    for (let t = 0; t < seconds; t += 0.1) {
      gulls.update(t, 0.1, true);
      look();
    }
  };

  it('白天不飛進北邊的高山，也不飛到龍的高度', () => {
    const gulls = new Gulls(new Object3D(), dock, []);
    fly(gulls, 200, () => {
      for (const { position: p } of gulls.roots) {
        expect(p.z).toBeGreaterThan(-14);
        expect(p.y).toBeLessThan(25);
      }
    });
  });

  it('遇到高的房子慢慢爬升飛過去，不會原地往上跳', () => {
    const house = new Mesh(new BoxGeometry(12, 46, 12)); // 屋頂 23 公尺
    house.position.set(-34, 0, 19);
    house.updateMatrixWorld();
    const gulls = new Gulls(new Object3D(), dock, [house]);
    const before = gulls.roots.map(() => NaN);
    fly(gulls, 200, () => {
      gulls.roots.forEach(({ position: p }, i) => {
        if (Math.abs(p.x + 34) < 6 && Math.abs(p.z - 19) < 6) expect(p.y).toBeGreaterThan(24);
        if (before[i]) expect(Math.abs(p.y - before[i])).toBeLessThan(0.8);
        before[i] = p.y;
      });
    });
  });

  it('晚上三隻都停回碼頭', () => {
    const gulls = new Gulls(new Object3D(), dock, []);
    gulls.setNight(true);
    fly(gulls, 8, () => {});
    for (const { position: p } of gulls.roots) {
      expect(Math.hypot(p.x - dock[0], p.z - dock[1])).toBeLessThan(2);
      expect(p.y).toBeLessThan(1);
    }
  });
});
