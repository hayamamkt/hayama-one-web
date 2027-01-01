import cape from '../../../../../public/models/ride/cape.json';
import fuji from '../../../../../public/models/ride/fuji.json';
import home from '../../../../../public/models/ride/home.json';
import sunflower from '../../../../../public/models/ride/sunflower.json';
import { zhTW } from '../../../core/i18n/dict.zh-tw';
import { RIDE_ISLANDS, RIDE_SPOTS } from '../../../core/site/ride';
import { Edge, RideData, RoadNet, STAR_GAP, STAR_LAPS, starPlaces, START_NODE } from './road';

/** 用真的島資料測：Blender 那邊改了路網，這裡也會知道 */
const ISLANDS: Record<(typeof RIDE_ISLANDS)[number], RideData> = {
  home: home as unknown as RideData,
  fuji: fuji as unknown as RideData,
  cape: cape as unknown as RideData,
  sunflower: sunflower as unknown as RideData,
};
const net = new RoadNet(ISLANDS.fuji);
/** 一大片風景的景點：沒有單一物件可以量（寶箱由寶箱怪自己量） */
const SCENERY_SPOTS = new Set(['station', 'cliff', 'village', 'field', 'chest']);

describe('每座島的路網', () => {
  for (const island of RIDE_ISLANDS) {
    const data = ISLANDS[island];
    const n = new RoadNet(data);

    describe(island, () => {
      it('碼頭只有一條路出去，往北（-z）騎', () => {
        expect(n.exits(START_NODE).length).toBe(1);
        expect(Math.cos(n.heading(n.start()))).toBeLessThan(-0.9);
      });

      it('每段路的兩端都接在路口上', () => {
        for (const e of n.edges) {
          for (const [node, s] of [
            [e.data.a, 0],
            [e.data.b, e.length],
          ] as const) {
            const [x, y, z] = e.at(s);
            const [nx, ny, nz] = data.nodes[node];
            expect(Math.hypot(x - nx, z - nz)).toBeLessThan(0.05);
            expect(Math.abs(y - ny)).toBeLessThan(0.05);
          }
        }
      });

      it('打卡點跟網站的清單一樣，而且都在路上', () => {
        // 'chest' 是寶箱怪山洞前的拍照位置（寶箱怪自己算主角，不在手帳的景點清單裡）
        expect(data.spots.map((s) => s.id).filter((id) => id !== 'chest')).toEqual([
          ...RIDE_SPOTS[island],
        ]);
        for (const { at } of data.spots) {
          const onRoad = data.edges.some((e) =>
            e.pts.some(([x, , z]) => Math.hypot(x - at[0], z - at[2]) < 0.01),
          );
          expect(onRoad).toBe(true);
        }
      });

      it('打卡點找得到它在哪段路上（騎到那裡才會停下來拍）', () => {
        for (const { at } of data.spots) expect(n.locate(at[0], at[2]).d).toBeLessThan(0.05);
      });

      it('星星：每段路都有，沿路差不多等距', () => {
        const stars = starPlaces(n);
        expect(stars.length).toBeGreaterThanOrEqual(8);
        expect(stars.length).toBeLessThanOrEqual(40);
        for (const e of n.edges) {
          const on = stars.filter((st) => st.edge === e).map((st) => st.s);
          expect(on.length).toBeGreaterThan(0);
          for (let i = 1; i < on.length; i++)
            expect(on[i] - on[i - 1]).toBeLessThan(STAR_GAP * 1.5);
        }
      });

      it('每段路都騎得到（路口不能迴轉，只有碼頭可以掉頭），星星才吃得完', () => {
        // 狀態是「在哪段路、往哪個方向」；到了路口照 exits 走，到了碼頭可以掉頭
        const key = (id: string, dir: number) => `${id}/${dir}`;
        const start = n.start();
        const seen = new Set([key(start.edge.data.id, start.dir)]);
        const queue = [start];
        while (queue.length) {
          const p = queue.shift()!;
          const node = n.nodeAhead(p);
          const next = n.exits(node, p).map((x) => n.enter(x, 0));
          if (node === START_NODE) next.push({ ...p, dir: p.dir > 0 ? -1 : 1 });
          for (const q of next) {
            if (seen.has(key(q.edge.data.id, q.dir))) continue;
            seen.add(key(q.edge.data.id, q.dir));
            queue.push(q);
          }
        }
        const ridden = new Set([...seen].map((k) => k.split('/')[0]));
        expect([...ridden].sort()).toEqual(n.edges.map((e) => e.data.id).sort());
      });

      it('挑戰的路線一趟經過每段路，星星全部吃得完；重複的不到 20 公尺，也沒有急轉彎', () => {
        const legs = n.follow(STAR_LAPS[island]);
        const length = (edges: Edge[]) => edges.reduce((sum, e) => sum + e.length, 0);
        expect(new Set(legs.map((l) => l.edge)).size).toBe(n.edges.length);
        expect(length(legs.map((l) => l.edge)) - length(n.edges)).toBeLessThan(20);
        for (const { turn } of legs.slice(1)) expect(Math.abs(turn)).toBeLessThan(1.75);
      });

      it('坡度不會陡到騎不上去', () => {
        for (const e of n.edges) {
          for (let s = 0; s < e.length; s += 1) {
            expect(Math.abs(e.slope(s))).toBeLessThan(0.32); // 建模時限制在 0.28（ride_kit.py 的 MAX_GRADE）
          }
        }
      });

      it('除了碼頭沒有死路，而且至少有一個岔路可以選', () => {
        const nodes = Object.keys(data.nodes).filter((id) => id !== START_NODE);
        let forks = 0;
        for (const node of nodes) {
          for (const e of n.edges) {
            for (const dir of [1, -1] as const) {
              if ((dir > 0 ? e.data.b : e.data.a) !== node) continue;
              const exits = n.exits(node, { edge: e, s: dir > 0 ? e.length : 0, dir });
              expect(exits.length).toBeGreaterThan(0);
              if (exits.length > 1) forks++;
            }
          }
        }
        expect(forks).toBeGreaterThan(0);
      });

      it('路的名字字典裡都有', () => {
        const names = Object.keys(zhTW.ride.roads);
        for (const e of data.edges) expect(names).toContain(e.name);
      });

      // 沒標 parts 的景點，拍照時只能用明信片的視線猜一個方框，常常跟真正的東西錯開，
      // 整座拍進去還會被說「主角被切掉一塊」。只有一大片風景（沒有單一物件）才可以不標
      it('有實體的景點都標了是哪幾個物件（parts）', () => {
        for (const spot of data.spots ?? []) {
          if (SCENERY_SPOTS.has(spot.id)) continue;
          expect(spot.parts?.length, spot.id).toBeGreaterThan(0);
        }
      });
    });
  }
});

describe('挑戰的路線', () => {
  it('本島騎完剛好停在碼頭路口', () => {
    const n = new RoadNet(ISLANDS.home);
    const last = n.follow(STAR_LAPS.home).at(-1)!;
    expect(n.nodeAhead(n.enter(last, 0))).toBe(n.nodeAhead(n.start()));
  });

  it('接不起來的路線會說是哪一段', () => {
    expect(() => net.follow(['pier', 'nowhere'])).toThrow('nowhere');
  });
});

describe('富士山島', () => {
  it('從碼頭出發，只有一條路，往北（-z）騎', () => {
    const p = net.start(START_NODE);
    expect(net.exits(START_NODE).length).toBe(1);
    expect(net.nodeAhead(p)).toBe('south');
    expect(Math.cos(net.heading(p))).toBeLessThan(-0.9); // 朝 -z
  });

  it('到了南邊路口：左邊湖畔（西）、中間環山公路往東、右邊海岸公路', () => {
    const p = net.start(START_NODE);
    const exits = net.exits(net.nodeAhead(p), { ...p, s: p.edge.length });
    expect(exits.map((e) => e.name)).toEqual(['lake', 'ring', 'coast']);
    expect(exits[0].turn).toBeGreaterThan(0.5); // 左轉
    expect(exits[2].turn).toBeLessThan(-0.5); // 右轉
  });

  it('往東繞，到了五合目的岔路：山路在左邊（靠山）', () => {
    const east = net.edges.find((e) => e.data.id === 'east')!;
    const exits = net.exits('e1', { edge: east, s: east.length, dir: 1 });
    expect(exits.map((e) => e.name)).toEqual(['mountain', 'ring', 'coast']);
  });

  it('過了路口會接到下一段路，多走的距離不會不見', () => {
    const p = net.start(START_NODE);
    const [, ring] = net.exits('south', { ...p, s: p.edge.length });
    const next = net.enter(ring, 0.8);
    expect(next.edge.data.id).toBe('east');
    expect(next.s).toBeCloseTo(0.8);
    expect(net.remaining(next)).toBeCloseTo(next.edge.length - 0.8);
  });
});
