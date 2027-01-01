import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { Footing, realRocks } from './footing';

/** 40 公尺見方的地：左半邊（x < 0）平的、高 1；右半邊是斜坡，每公尺高 0.6 */
function island(): Group {
  const land = new PlaneGeometry(40, 40, 40, 40).rotateX(-Math.PI / 2);
  const at = land.attributes['position']!;
  for (let i = 0; i < at.count; i++) at.setY(i, 1 + Math.max(0, at.getX(i)) * 0.6);
  const terrain = new Mesh(land, new MeshBasicMaterial());
  terrain.name = 'terrain';
  const hut = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial());
  hut.position.set(-10, 2, 0);
  return new Group().add(terrain, hut);
}

/** 半埋的石頭：中心比地面低 */
function stones(...at: Vector3[]): Group {
  const material = new MeshBasicMaterial();
  material.name = 'r_A39E95';
  const mesh = new InstancedMesh(new BoxGeometry(2, 2, 2), material, at.length);
  at.forEach((p, i) => mesh.setMatrixAt(i, new Matrix4().setPosition(p)));
  return new Group().add(mesh);
}

describe('Footing', () => {
  const rock = new Vector3(-5, 0.4, 8);
  const plants = stones(rock);
  const footing = Footing.around(island(), plants, [
    rock,
    new Vector3(-10, 0, 0),
    new Vector3(5, 0, 0),
  ]);

  it('平地站得下，高度是地面，不是旁邊石頭的中心', () => {
    expect(footing.seat(-7.5, 8, 0.7)).toBeCloseTo(1);
  });

  it('斜坡、屋子裡、石頭上、海邊外面都不能去', () => {
    expect(footing.seat(5, 0, 0.7)).toBeNull();
    expect(footing.seat(-10, 0, 0.7)).toBeNull();
    expect(footing.seat(-5, 8, 0.7)).toBeNull();
    expect(footing.seat(-5, 30, 0.7)).toBeNull();
  });

  it('直直走過去會撞到屋子就不算通', () => {
    expect(footing.clear(new Vector3(-13, 1, 0), new Vector3(-7, 1, 0), 0.5)).toBe(false);
    expect(footing.clear(new Vector3(-13, 1, 3), new Vector3(-7, 1, 3), 0.5)).toBe(true);
  });

  it('找得到真的石頭：位置和半徑', () => {
    const [found] = realRocks(plants);
    expect(found!.at.x).toBeCloseTo(-5);
    expect(found!.r).toBeCloseTo(1);
  });
});
