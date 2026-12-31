import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RedFormat,
  type Texture,
  Vector4,
} from 'three';

/**
 * 河口那一塊的水邊：從 (x0, z0) 起每 step 公尺一點，先往 x 再往 z，d 是離水邊多遠（公分，水裡是正的）。
 * 海岸線直直橫過河口，沙灘卻往島裡凹；海面（sea.ts）和河面（look.ts）照這張表才貼得住沙灘。
 * 見 build_island.py 的 river_mouth
 */
export interface RiverMouth {
  x0: number;
  z0: number;
  step: number;
  cols: number;
  rows: number;
  d: number[];
}

export interface MouthUniforms {
  uMouth: { value: Texture | null };
  uMouthBox: { value: Vector4 };
}

/** 做成一張小貼圖，讓每個像素自己查；沒有河口的島給一個碰不到的範圍 */
export function mouthUniforms(mouth?: RiverMouth): MouthUniforms {
  if (!mouth) return { uMouth: { value: null }, uMouthBox: { value: new Vector4(1e6, 1e6, 1, 1) } };
  const { x0, z0, step, cols, rows, d } = mouth;
  const metres = Uint16Array.from(d, (cm) => DataUtils.toHalfFloat(cm / 100));
  const map = new DataTexture(metres, cols, rows, RedFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const box = new Vector4(x0, z0, (cols - 1) * step, (rows - 1) * step);
  return { uMouth: { value: map }, uMouthBox: { value: box } };
}

/** mouthShore(p)：(離水邊多遠, 這張表算幾成)；表的邊緣 1.5 公尺慢慢換回原本的算法，外面是 0 */
export const MOUTH_GLSL = `
  uniform sampler2D uMouth;
  uniform vec4 uMouthBox;
  vec2 mouthShore(vec2 p) {
    vec2 q = (p - uMouthBox.xy) / uMouthBox.zw;
    vec2 rim = min(q, 1.0 - q) * uMouthBox.zw;
    float w = smoothstep(0.0, 1.5, min(rim.x, rim.y));
    if (w <= 0.0) return vec2(0.0);
    vec2 size = vec2(textureSize(uMouth, 0));
    return vec2(texture2D(uMouth, (q * (size - 1.0) + 0.5) / size).r, w);  // 量的點在每一格的正中央
  }
`;
