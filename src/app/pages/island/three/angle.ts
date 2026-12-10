import { MathUtils } from 'three';

/** 角度內插，走比較近的那一邊 */
export function lerpAngle(a: number, b: number, k: number): number {
  const d = MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI;
  return a + d * k;
}
