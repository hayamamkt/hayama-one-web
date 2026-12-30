import { InstancedMesh, Matrix4, type Object3D, Vector3 } from 'three';

/**
 * 把一大群分身（GPU instancing）照位置切成一塊一塊，每塊各自一個 InstancedMesh。
 * 整座島的樹是同一個 InstancedMesh 時，只要看得到一棵，全部都要送去畫；離島很大、樹很多，
 * 切開以後在鏡頭後面、陰影範圍外的塊整塊跳過。形狀和材質還是共用的
 */
export function tileInstances(root: Object3D, size: number): void {
  root.updateWorldMatrix(false, true);
  const all: InstancedMesh[] = [];
  root.traverse((o) => {
    if (o instanceof InstancedMesh) all.push(o);
  });
  const local = new Matrix4();
  const at = new Vector3();
  for (const mesh of all) {
    const tiles = new Map<string, number[]>();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, local);
      at.setFromMatrixPosition(local.premultiply(mesh.matrixWorld));
      const key = `${Math.floor(at.x / size)},${Math.floor(at.z / size)}`;
      const list = tiles.get(key);
      if (list) list.push(i);
      else tiles.set(key, [i]);
    }
    if (tiles.size < 2) continue;
    const parent = mesh.parent!;
    for (const list of tiles.values()) {
      const tile = new InstancedMesh(mesh.geometry, mesh.material, list.length);
      list.forEach((from, i) => {
        mesh.getMatrixAt(from, local);
        tile.setMatrixAt(i, local);
      });
      tile.name = mesh.name;
      tile.position.copy(mesh.position);
      tile.quaternion.copy(mesh.quaternion);
      tile.scale.copy(mesh.scale);
      parent.add(tile);
    }
    parent.remove(mesh);
    mesh.dispose();
  }
}
