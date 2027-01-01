import {
  AnimationClip,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  NumberKeyframeTrack,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import { FULL, loadBones, saveBones } from '../../core/site/bone-store';
import { BonePile } from './bone-pile';
import { BoneSacks } from './bone-sack';
import type { Tunnel } from './burrow';
import { Goblin } from './goblin';
import { NavGrid } from './nav-grid';

const DT = 1 / 30;
const HALF = 18;

/** 36 公尺見方的平地（高 2 公尺）；中間一道牆，只留北邊一個口；東邊一條南北向的路 */
async function field(more: Object3D[] = []): Promise<NavGrid> {
  const n = (HALF * 2) / 0.6;
  const flat = (w: number, h: number, name: string, nx = 1, nz = 1) => {
    const m = new Mesh(
      new PlaneGeometry(w, h, nx, nz).rotateX(-Math.PI / 2),
      new MeshBasicMaterial(),
    );
    m.name = name;
    m.position.y = 2;
    return m;
  };
  const terrain = flat(HALF * 2, HALF * 2, 'terrain', n, n);
  const road = flat(3, HALF * 2, 'roads');
  road.position.x = 10;
  const wall = new Mesh(new BoxGeometry(1, 4, 28), new MeshBasicMaterial());
  wall.name = 'bld_wall';
  wall.position.set(0, 3, 4);
  const root = new Group().add(terrain, road, wall, ...more);
  root.updateMatrixWorld(true);
  return NavGrid.survey({ terrain: [terrain], root, plants: new Group(), keepOut: [] });
}

function model(clips = ['idle', 'walk', 'run', 'scoop', 'startle', 'sleep']): Object3D {
  const root = new Group().add(new Mesh(new BoxGeometry(1, 2, 1), new MeshBasicMaterial()));
  root.animations = clips.map(
    (name) => new AnimationClip(name, 1, [new NumberKeyframeTrack('.visible', [0, 1], [1, 1])]),
  );
  return root;
}

/** 塔邊的洞口在牆的西邊，小舖的在東邊 */
const TUNNEL: Tunnel = {
  tower: { at: [-12, -6], beside: [-10.8, -6] },
  shop: { at: [6, 12], beside: [4.8, 12] },
  sacks: [
    [4, 14],
    [5, 15],
  ],
};

const bone = () => new Mesh(new BoxGeometry(1, 0.1, 0.3), new MeshBasicMaterial());

describe('走路的格子圖', () => {
  it('繞過牆走得到另一邊，路上每一步都站得下、不穿牆', async () => {
    const grid = await field();
    const [from, to] = [
      [-4.2, 8.4],
      [4.2, 8.4],
    ] as const;
    expect(grid.clear(from, to)).toBe(false);
    const path = grid.path(from, to)!;
    expect(path.at(-1)![0]).toBeCloseTo(4.2);
    const north = Math.min(...path.map(([, z]) => z));
    expect(north).toBeLessThan(-10); // 牆只有北邊有口
    let at: readonly [number, number] = from;
    for (const next of path) {
      expect(grid.clear(at, next, true)).toBe(true);
      at = next;
    }
  });

  it('牆裡面、島外面走不到；地面高度照地形', async () => {
    const grid = await field();
    expect(grid.isOpen(0, 4)).toBe(false);
    expect(grid.path([-4, 0], [0, 4])).toBeNull();
    expect(grid.path([-4, 0], [99, 0])).toBeNull();
    expect(grid.heightAt(-4.1, 3.3)).toBeCloseTo(2);
    expect(grid.isRoad(10, 0)).toBe(true);
    expect(grid.reach([-4.2, 0]).some(([x]) => Math.abs(x - 10) < 1)).toBe(false); // 目的地不挑在路上
  });

  it('高架的東西從底下走得過去，矮的會擋住', async () => {
    const slab = (y: number, x: number) => {
      const m = new Mesh(new BoxGeometry(3, 0.2, 3), new MeshBasicMaterial());
      m.position.set(x, y, 0);
      return m;
    };
    const grid = await field([slab(6, -6), slab(2.8, -12)]);
    expect(grid.isOpen(-6, 0)).toBe(true);
    expect(grid.isOpen(-12, 0)).toBe(false);
  });
});

describe('塔底下的骨頭堆', () => {
  beforeEach(() => localStorage.clear());

  it('丟一根下來彈兩下，堆高一層，記在瀏覽器；滿了不會再高', () => {
    saveBones(FULL - 1);
    const pile = new BonePile(new Vector3(3, 2, 1));
    pile.stock(bone());
    for (let round = 0; round < 2; round++) {
      const b = bone();
      new Group().add(b);
      b.position.set(0, 16, 0);
      let hits = 0;
      pile.drop(b, (at) => {
        hits++;
        expect(Math.hypot(at.x - 3, at.z - 1)).toBeLessThan(0.3); // 掉在骨堆上
      });
      const before = pile.stage;
      for (let i = 0; i < 60; i++) pile.update(1 / 60);
      expect(pile.stage).toBe(before); // 還在半空中
      for (let i = 0; i < 300; i++) pile.update(1 / 60);
      expect(hits).toBe(3); // 落地一次、彈兩下
      expect(b.parent).toBeNull();
      expect(pile.stage).toBe(FULL);
    }
    expect(loadBones('')).toBe(FULL);
  });
});

describe('一根大骨頭', () => {
  it('一次堆高好幾層，頂多堆到滿', () => {
    saveBones(1);
    const pile = new BonePile(new Vector3());
    const drop = (layers: number) => {
      pile.drop(bone(), () => {}, layers);
      for (let i = 0; i < 300; i++) pile.update(1 / 60);
      return pile.stage;
    };
    expect(drop(2)).toBe(3);
    expect(drop(3)).toBe(FULL);
  });
});

describe('哥布林', () => {
  beforeEach(() => localStorage.clear());

  async function setup(
    bones: number,
    extra: Partial<{ others: Vector3[]; bike: Vector3; guest: boolean }> = {},
  ) {
    saveBones(bones);
    const grid = await field();
    const pile = new BonePile(new Vector3(-6, 2, 4));
    pile.stock(bone());
    const onDeliver = vi.fn();
    const sacks = new BoneSacks(TUNNEL.sacks, () => 2);
    const world = {
      grid,
      pile,
      tunnel: TUNNEL,
      sacks,
      onDeliver,
      guest: () => !!extra.guest,
      others: () => extra.others ?? [],
      bike: () => extra.bike ?? null,
    };
    return { grid, pile, world };
  }
  const run = (g: Goblin, seconds: number, each: () => boolean | void = () => {}) => {
    for (let t = 0; t < seconds; t += DT) {
      g.update(DT);
      if (each()) return t;
    }
    return null;
  };

  it('白天到處走：不進牆裡、不瞬間移動，腳踩在地上', async () => {
    const { grid, world } = await setup(1);
    const g = new Goblin(model(), world, false);
    const last = g.root.position.clone();
    let far = 0;
    run(g, 300, () => {
      const p = g.root.position;
      expect(grid.clear([p.x, p.z], [p.x, p.z], true)).toBe(true);
      expect(p.distanceTo(last)).toBeLessThan(0.15);
      expect(p.y).toBeCloseTo(2);
      far = Math.max(far, p.distanceTo(world.pile.at));
      last.copy(p);
    });
    expect(far).toBeGreaterThan(8);
  });

  it('骨頭堆滿了就來清，裝成一包鑽地道送到小舖旁邊放下，再鑽回來；沒滿不會動它', async () => {
    const { pile, world } = await setup(FULL - 1);
    const g = new Goblin(model(), world, false);
    run(g, 60);
    expect(pile.stage).toBe(FULL - 1);

    localStorage.clear();
    const full = await setup(FULL);
    const h = new Goblin(model(), full.world, false);
    const p = h.root.position;
    const near = ([x, z]: readonly [number, number]) => Math.hypot(p.x - x, p.z - z) < 0.1;
    expect(run(h, 90, () => full.pile.stage === 0)).not.toBeNull();
    expect(loadBones('')).toBe(0);
    expect(h.busy).toBe(true); // 還扛在背上
    expect(run(h, 90, () => h.hidden)).not.toBeNull();
    expect(near(TUNNEL.tower.at)).toBe(true);
    expect(h.root.visible).toBe(false);
    expect(h.poke(new Vector3())).toBe(true); // 地底下點不到，照樣趕路
    expect(run(h, 30, () => full.world.onDeliver.mock.calls.length > 0)).not.toBeNull();
    expect(near(TUNNEL.shop.beside)).toBe(true);
    expect(run(h, 30, () => h.hidden)).not.toBeNull();
    expect(near(TUNNEL.shop.at)).toBe(true);
    expect(run(h, 30, () => !h.busy)).not.toBeNull();
    expect(near(TUNNEL.tower.beside)).toBe(true);
    expect(p.y).toBeCloseTo(2);
    expect(h.root.scale.x).toBe(1);
    expect(full.world.onDeliver).toHaveBeenCalledTimes(1);
    expect(full.world.sacks.count).toBe(2); // 本來那包和新的這包
  });

  it('洞口有人擋著就在地底下等，走開了才出來；交貨時天黑，送完才回去睡', async () => {
    const guest = new Vector3(TUNNEL.shop.at[0], 2, TUNNEL.shop.at[1]);
    const { world } = await setup(FULL, { others: [guest] });
    const g = new Goblin(model(), world, false);
    expect(run(g, 180, () => g.hidden)).not.toBeNull();
    run(g, 30);
    expect(g.hidden).toBe(true);
    guest.set(-17, 2, -17);
    g.setNight(true);
    expect(run(g, 180, () => g.asleep)).not.toBeNull();
    expect(world.onDeliver).toHaveBeenCalledTimes(1);
  });

  it('有客人在小舖等，骨堆沒滿也去清、送過來；一層都沒有就不去', async () => {
    const { pile, world } = await setup(1, { guest: true });
    const g = new Goblin(model(), world, false);
    expect(run(g, 90, () => world.onDeliver.mock.calls.length > 0)).not.toBeNull();
    expect(pile.stage).toBe(0);
    run(g, 90);
    expect(world.onDeliver).toHaveBeenCalledTimes(1);
  });

  it('交貨的路上直接換日夜（減少動態效果）：回到床邊，看得到、不縮著', async () => {
    const { world } = await setup(FULL);
    const g = new Goblin(model(), world, false);
    run(g, 180, () => g.hidden);
    g.setNight(true, true);
    expect(g.asleep).toBe(true);
    expect(g.root.visible).toBe(true);
    expect(g.root.scale.x).toBe(1);
    expect(g.root.position.distanceTo(world.pile.at)).toBeLessThan(5);
  });

  it('晚上回去睡，點了只翻身；天亮就起床。睡著時骨堆滿了，天亮才清', async () => {
    const { pile, world } = await setup(1);
    const g = new Goblin(model(), world, false);
    run(g, 40);
    g.setNight(true);
    expect(run(g, 120, () => g.asleep)).not.toBeNull();
    const bed = g.root.position.clone();
    expect(bed.distanceTo(pile.at)).toBeLessThan(5);
    expect(g.poke(new Vector3(0, 10, 20))).toBe(false);
    run(g, 5);
    expect(g.asleep).toBe(true);
    expect(g.root.position.distanceTo(bed)).toBe(0);
    g.setNight(false);
    run(g, 1);
    expect(g.asleep).toBe(false);
  });

  it('醒著被點到會跳起來，可以一直點；正在清骨頭被點到，之後還是會清完', async () => {
    const { pile, world } = await setup(FULL);
    const g = new Goblin(model(), world, false);
    run(g, 60, () => pile.stage < FULL);
    for (let i = 0; i < 6; i++) {
      expect(g.poke(new Vector3(0, 10, 20))).toBe(true);
      run(g, 0.3);
    }
    expect(run(g, 60, () => pile.stage === 0)).not.toBeNull();
  });

  it('有人擋在前面就停下來，不會穿過去；車子靠近時不踏上馬路', async () => {
    const wall = [new Vector3()];
    const { grid, world } = await setup(1, { others: wall });
    const g = new Goblin(model(), world, false);
    run(g, 120, () => {
      const p = g.root.position;
      const yaw = g.root.rotation.y;
      // 一直站在牠前面 1.2 公尺
      wall[0].set(p.x + Math.sin(yaw) * 1.2, 2, p.z + Math.cos(yaw) * 1.2);
    });
    const bike = new Vector3();
    const road = await setup(1, { bike });
    const h = new Goblin(model(), road.world, false);
    run(h, 400, () => {
      const p = h.root.position;
      bike.copy(p); // 車子永遠在旁邊
      expect(grid.isRoad(p.x, p.z)).toBe(false);
    });
  });

  it('有事要辦時被一直不走的東西擋住，會繞過去；四面都是人就擠過去，不會耗在原地', async () => {
    const still = Array.from({ length: 9 }, (_, i) => new Vector3(-14 + i * 2, 2, -8));
    for (const others of [[new Vector3(-9, 2, 1)], still]) {
      const { world } = await setup(FULL, { others });
      const g = new Goblin(model(), world, false);
      expect(run(g, 150, () => g.hidden)).not.toBeNull();
    }
    const { grid, pile, world } = await setup(FULL);
    const crowd: Vector3[] = [];
    const g = new Goblin(model(), { ...world, others: () => crowd }, false);
    run(g, 60, () => pile.stage === 0);
    const { x, z } = g.root.position;
    for (let i = 0; i < 8; i++)
      crowd.push(new Vector3(x + Math.sin(i * 0.785) * 1.5, 2, z + Math.cos(i * 0.785) * 1.5));
    expect(run(g, 150, () => g.hidden)).not.toBeNull();
    expect(grid.isOpen(x, z)).toBe(true);
  });

  it('模型少了幾段動畫也照樣過日子（先有 idle、walk 就能換上來）', async () => {
    const { pile, world } = await setup(FULL);
    const g = new Goblin(model(['idle', 'walk']), world, false);
    expect(run(g, 90, () => pile.stage === 0)).not.toBeNull();
  });
});

describe('小舖旁邊的骨頭袋', () => {
  it('一包一包放，放滿了收走最舊的，不會越堆越多', () => {
    const sacks = new BoneSacks(TUNNEL.sacks, () => 2);
    expect(sacks.count).toBe(1);
    for (let i = 0; i < 5; i++) {
      const { next } = sacks;
      sacks.toss(new Vector3(6, 4, 12), 1);
      let landed = 0;
      for (let t = 0; t < 3; t += DT) landed += +sacks.update(DT);
      expect(landed).toBe(1);
      expect(sacks.root.children.at(-1)!.position.distanceTo(next)).toBeLessThan(0.01);
      expect(sacks.count).toBe(2);
      expect(sacks.root.children.length).toBe(2);
    }
  });
});
