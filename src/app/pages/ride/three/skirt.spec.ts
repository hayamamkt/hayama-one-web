import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
} from 'three';
import { Skirt } from './skirt';

const SEAT = { y: 0.45, edge: 0.15 };

/** 坐著的小人：髖骨、兩條往前伸的大腿、垂下來的小腿，和一圈裙子 */
function sitter() {
  const bone = (name: string, x: number, y: number, z: number) => {
    const b = new Bone();
    b.name = name;
    b.position.set(x, y, z);
    return b;
  };
  const hips = bone('Hips', 0, 0.5, 0);
  const sides = [1, -1].map((side) => {
    const name = side > 0 ? 'L' : 'R';
    const thigh = bone(`UpperLeg${name}`, 0.1 * side, 0, 0);
    const shin = bone(`LowerLeg${name}`, 0, -0.3, 0);
    hips.add(thigh.add(shin));
    return { side, thigh, shin };
  });
  const root = new Group().add(hips);
  root.updateMatrixWorld(true);
  const bones = [hips, ...sides.flatMap(({ thigh, shin }) => [thigh, shin])];
  const skeleton = new Skeleton(bones);

  const mesh = (points: readonly (readonly [number, number, number, Bone])[]) => {
    const geometry = new BufferGeometry();
    const skin = points.flatMap(([, , , b]) => [bones.indexOf(b), 0, 0, 0]);
    const weight = points.flatMap(() => [1, 0, 0, 0]);
    const at = points.flatMap(([x, y, z]) => [x, y, z]);
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skin, 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4));
    const m = new SkinnedMesh(geometry, new MeshBasicMaterial());
    root.add(m);
    m.bind(skeleton);
    return m;
  };
  const turns = Array.from({ length: 12 }, (_, k) => (k / 12) * Math.PI * 2);
  const ring = (x: number, y: number, r: number, of: Bone) =>
    turns.map((a) => [x + Math.sin(a) * r, y, Math.cos(a) * r, of] as const);
  const legs = mesh(
    sides.flatMap(({ side, thigh, shin }) => [
      ...[0.45, 0.35, 0.25].flatMap((y) => ring(0.1 * side, y, 0.05, thigh)),
      ...[0.15, 0.05].flatMap((y) => ring(0.1 * side, y, 0.04, shin)),
    ]),
  );
  const skirt = mesh([0.55, 0.45, 0.35, 0.25].flatMap((y, k) => ring(0, y, 0.16 + k * 0.03, hips)));
  for (const { thigh, shin } of sides) {
    thigh.rotation.x = -Math.PI / 2;
    shin.rotation.x = Math.PI / 2;
  }
  return { root, skirt: new Skirt([skirt], [legs], root) };
}

describe('Skirt', () => {
  it('車子剛騎走、矩陣還沒更新時，裙子擺出來的樣子也一樣', () => {
    const { root, skirt } = sitter();
    const bike = new Group().add(root);
    const [before] = skirt.drape(SEAT);
    bike.position.set(20, 1, -35);
    bike.rotation.y = 2;
    const [after] = skirt.drape(SEAT);
    const off = before.map((v, i) => Math.abs(v - after[i]));
    expect(Math.max(...off)).toBeLessThan(1e-3);
  });

  it('裙襬蓋過膝蓋，不會飛出去', () => {
    const { skirt } = sitter();
    const [shape] = skirt.drape(SEAT);
    const front = Math.max(...shape.filter((_, i) => i % 3 === 2));
    expect(front).toBeGreaterThan(0.3); // 膝蓋在 0.3
    expect(front).toBeLessThan(0.5);
  });
});
