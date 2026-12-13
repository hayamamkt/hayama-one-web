import { Box3, Mesh, MeshBasicMaterial, PerspectiveCamera, SphereGeometry, Vector3 } from 'three';
import { type Candidate, measure } from './photo-facts';

/** 一顆圓圓的「史萊姆」，斜斜地放在照片靠右的地方 */
function setup(x: number) {
  const camera = new PerspectiveCamera(40, 1.5, 0.1, 500);
  camera.position.set(0, 1.5, 0);
  camera.lookAt(0, 1.5, -10);
  const slime = new Mesh(new SphereGeometry(0.55, 24, 16), new MeshBasicMaterial());
  slime.position.set(x, 0.55, -6);
  slime.rotation.y = Math.PI / 4;
  slime.updateMatrixWorld();
  const c: Candidate = { kind: 'slime', box: new Box3().setFromObject(slime), parts: [slime] };
  return { camera, slime, c };
}

describe('measure', () => {
  it('圓的東西靠近照片邊、但整顆都在照片裡：不算被切掉', () => {
    // 這個位置史萊姆的右緣離照片右邊還有一點距離，但外框的角已經跑出去了
    const { camera, c } = setup(2.5);
    const [s] = measure(camera, { w: 1, h: 1 }, [c], []);
    expect(s.cut).toBe(0);
  });

  it('真的跑出照片一半：算被切掉', () => {
    const { camera, c } = setup(3.6);
    const [s] = measure(camera, { w: 1, h: 1 }, [c], []);
    expect(s.cut).toBeGreaterThan(0.25);
  });

  it('沒有物件的景點還是用外框量', () => {
    const { camera } = setup(0);
    const box = new Box3().setFromCenterAndSize(new Vector3(0, 1.5, -10), new Vector3(2, 2, 2));
    const [s] = measure(camera, { w: 1, h: 1 }, [{ kind: 'spot', id: 'x', box }], []);
    expect(s.cut).toBe(0);
    expect(s.area).toBeGreaterThan(0);
  });

  it('長長的建築在旁邊、有一截跨到鏡頭後面：不會變成塞滿整張的主角', () => {
    // 從鏡頭左後方一路延伸到左前方的長條（像站在廣場邊拍別的方向）
    const { camera } = setup(0);
    const box = new Box3(new Vector3(-30, 0, -20), new Vector3(-8, 4, 15));
    const [s] = measure(camera, { w: 1, h: 1 }, [{ kind: 'spot', id: 'side', box }], []);
    // 以前只要有一角在背後，就當成塞滿整張（面積 0.7）
    expect(s?.area ?? 0).toBeLessThan(0.3);
  });

  it('整個在鏡頭後面：拍不到', () => {
    const { camera } = setup(0);
    const box = new Box3().setFromCenterAndSize(new Vector3(0, 1.5, 10), new Vector3(4, 4, 4));
    expect(measure(camera, { w: 1, h: 1 }, [{ kind: 'spot', id: 'back', box }], [])).toEqual([]);
  });
});
