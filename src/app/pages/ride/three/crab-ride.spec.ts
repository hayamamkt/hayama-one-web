import { Object3D, Vector3 } from 'three';
import { reach } from './crab-ride';

describe('手腳伸過去（兩節骨頭）', () => {
  const limb = () => {
    const root = new Object3D();
    const [a, b, c] = [new Object3D(), new Object3D(), new Object3D()];
    root.rotation.set(0.3, 1, -0.2);
    root.add(a);
    a.add(b);
    b.add(c);
    a.position.set(1, 2, 3);
    b.position.set(0, -0.3, 0.05);
    c.position.set(0, -0.25, -0.05);
    root.updateMatrixWorld(true);
    return [a, b, c] as [Object3D, Object3D, Object3D];
  };
  const at = (o: Object3D) => o.getWorldPosition(new Vector3());

  it('搆得到：末端剛好在目標上，每一格重擺也不會跑掉', () => {
    const bones = limb();
    const goal = at(bones[0]).add(new Vector3(0.2, -0.1, 0.3));
    for (let i = 0; i < 5; i++) reach(bones, goal);
    expect(at(bones[2]).distanceTo(goal)).toBeLessThan(1e-4);
    expect(at(bones[0]).distanceTo(at(bones[1]))).toBeCloseTo(Math.hypot(0.3, 0.05), 5);
  });

  it('太遠：朝著目標伸直，不會拉長', () => {
    const bones = limb();
    const start = at(bones[0]);
    reach(bones, start.clone().add(new Vector3(0, 0, 5)));
    const end = at(bones[2]).sub(start);
    expect(end.length()).toBeLessThan(0.57);
    expect(end.normalize().z).toBeGreaterThan(0.999);
  });
});
