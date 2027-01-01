import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 用程式捏的小東西（洞口、骨頭袋）共用：顏色塗在頂點上，整個併成一個網格 */

const BONE = '#F1EAD8';

/** 整塊塗一個顏色，只留併網格用得到的資料 */
export function paint(g: BufferGeometry, color: string): BufferGeometry {
  g.deleteAttribute('uv');
  const c = new Color(color).toArray();
  const n = g.attributes['position']!.count;
  const fill = Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3]);
  return g.setAttribute('color', new BufferAttribute(fill, 3));
}

export const weld = (parts: readonly BufferGeometry[]): BufferGeometry =>
  mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));

/** 一根直立的骨頭（中心在原點），兩頭各兩個圓球 */
export const fishbone = (length: number): BufferGeometry[] =>
  [
    new CylinderGeometry(0.035, 0.035, length, 6),
    ...[-1, 1].flatMap((end) =>
      [-1, 1].map((s) =>
        new IcosahedronGeometry(0.06, 1).translate(s * 0.045, (end * length) / 2, 0),
      ),
    ),
  ].map((g) => paint(g, BONE));
