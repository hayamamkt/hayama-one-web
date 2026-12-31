import cape from '../../../../../public/models/ride/cape.json';
import fuji from '../../../../../public/models/ride/fuji.json';
import home from '../../../../../public/models/ride/home.json';
import sunflower from '../../../../../public/models/ride/sunflower.json';
import { nearHarbor } from './koko-spot';
import { RingRoad } from './ring-road';
import { type RideData, RoadNet } from './road';

const NETS = Object.entries({ home, fuji, cape, sunflower }).map(
  ([id, data]) => [id, new RoadNet(data as unknown as RideData)] as const,
);
const around = (net: RoadNet) => RingRoad.around(net, (_x, _z, near) => near)!;

describe('大噗溜王繞島的路', () => {
  it.each(NETS)('%s：每一步都踩在馬路上，頭尾接得起來', (_id, net) => {
    const ring = around(net);
    let last = ring.at(-0.5)[0];
    for (let d = 0; d < ring.length; d += 0.5) {
      const [p] = ring.at(d);
      expect(net.locate(p.x, p.z).d).toBeLessThan(0.1);
      expect(p.distanceTo(last)).toBeLessThan(0.8);
      last = p;
    }
  });

  it('本島：不走碼頭那一條，也不會進到小舖、吊飾架、出租腳踏車那一帶', () => {
    const ring = around(NETS[0][1]);
    for (let d = 0; d < ring.length; d += 0.5) {
      const [p] = ring.at(d);
      expect(nearHarbor(p.x, p.z, 0)).toBe(false);
    }
  });
});
