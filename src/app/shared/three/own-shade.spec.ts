import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { OwnShade } from './own-shade';

/** 查陰影時，車上的一點會被當成在世界的哪裡 */
function lookup(shade: OwnShade, material: MeshStandardMaterial, root: Group, local: Vector3) {
  const shader = { uniforms: {} as Record<string, { value: never }>, vertexShader: '' };
  material.onBeforeCompile(shader as never, null as never);
  root.updateMatrixWorld(true);
  return local
    .clone()
    .applyMatrix4(root.matrixWorld)
    .applyMatrix4(shader.uniforms['uRewind'].value);
}

describe('OwnShade', () => {
  const setup = () => {
    const root = new Group();
    const material = new MeshStandardMaterial();
    root.add(new Mesh(undefined, material));
    const shade = new OwnShade(root);
    shade.adopt(root);
    const hub = new Vector3(0.1, 0.2, -0.3);
    return { root, material, shade, hub };
  };

  it('沒重畫陰影的那幾格，查的是上次畫的時候那一點的位置', () => {
    const { root, material, shade, hub } = setup();
    root.position.set(5, 1, 2);
    shade.update(true);
    const then = lookup(shade, material, root, hub);

    root.position.set(5.3, 1.1, 2.4);
    root.rotation.y = 0.4; // 轉彎
    shade.update(false);
    expect(lookup(shade, material, root, hub).distanceTo(then)).toBeLessThan(1e-9);
  });

  it('重畫陰影的那一格，查的就是現在的位置', () => {
    const { root, material, shade, hub } = setup();
    shade.update(true);
    root.position.set(3, 0, 0);
    shade.update(true);
    const now = hub.clone().add(root.position);
    expect(lookup(shade, material, root, hub).distanceTo(now)).toBeLessThan(1e-9);
  });
});
