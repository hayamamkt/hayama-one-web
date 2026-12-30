import { BoxGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { TriGrid } from './tri-grid';

describe('照格子找三角形', () => {
  const grid = new TriGrid();
  const floor = new Mesh(new PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial());
  floor.position.y = 1;
  const box = new Mesh(new BoxGeometry(2, 3, 2), new MeshBasicMaterial());
  box.position.set(5.3, 2.5, -0.4);
  grid.add(floor);
  grid.add(box);

  it('量得到最高的表面，外面什麼都沒有', () => {
    expect(grid.heightAt(-3.2, 4.1)).toBeCloseTo(1);
    expect(grid.heightAt(5.1, -0.2)).toBeCloseTo(4);
    expect(grid.heightAt(50, 0)).toBe(-Infinity);
  });

  it('射線停在牆前面；沒碰到就是最遠的距離；從背面看不擋', () => {
    const from = new Vector3(-4.5, 2, -0.3);
    expect(grid.ray(from, new Vector3(1, 0, 0), 30)).toBeCloseTo(8.8);
    expect(grid.ray(from, new Vector3(1, 0, 0), 5)).toBe(5);
    expect(grid.ray(from, new Vector3(0, 0, 1), 30)).toBe(30);
    expect(grid.ray(from, new Vector3(0, -1, 0), 30)).toBeCloseTo(1);
    expect(grid.ray(new Vector3(-4, 0, 0), new Vector3(0, 1, 0), 30)).toBe(30);
  });

  it('旁邊有沒有東西：只看指定的高度', () => {
    expect(grid.near(4, 0, 1.4, 2.5, 0.35)).toBe(true);
    expect(grid.near(3.5, 0, 1.4, 2.5, 0.35)).toBe(false);
    expect(grid.near(4, 0, 4.2, 5, 0.35)).toBe(false);
  });
});
