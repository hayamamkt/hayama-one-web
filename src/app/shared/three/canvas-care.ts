import type { DirectionalLight, WebGLRenderer } from 'three';

/** 畫布被收走後等多久（毫秒）：瀏覽器常常自己會還回來，等不到才當作沒了 */
const PATIENCE = 3000;

/**
 * 手機記憶體不夠時，瀏覽器會把 3D 畫布收走（webglcontextlost），畫面就停住或變空白。
 * 還得回來 Three.js 會自己接著畫；還不回來就叫 gone。回傳的函式用來停止看守
 */
export function watchCanvas(canvas: HTMLCanvasElement, gone: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const lost = () => {
    clearTimeout(timer);
    // 切到別的 App 時被收走的，回來才會還：畫面藏著的時候不算時間
    timer = setTimeout(() => (document.hidden ? lost() : gone()), PATIENCE);
  };
  const back = () => clearTimeout(timer);
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', back);
  return () => {
    back();
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', back);
  };
}

/** 畫布還在嗎（沒被瀏覽器收走） */
export const canvasAlive = (renderer: WebGLRenderer): boolean =>
  !renderer.getContext().isContextLost();

/**
 * 換頁離開、場景先留著：畫面和陰影的暫存圖很大又馬上能重畫，先還給手機。
 * 回來時 setSize 就會照畫面大小重建，陰影要設 shadowMap.needsUpdate
 */
export function shrinkCanvas(renderer: WebGLRenderer, sun: DirectionalLight): void {
  renderer.setSize(1, 1, false);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
}

/** 整個不要了：馬上把畫布還給瀏覽器（手機同時能開的很少，等它自己回收太慢） */
export function discardCanvas(renderer: WebGLRenderer): void {
  renderer.dispose();
  if (canvasAlive(renderer)) renderer.forceContextLoss();
}

/** 網路斷一下、手機一時擠不出記憶體都很常見：失敗了先讓出空間（makeRoom），等一下再試一次 */
export async function tryTwice<T>(build: () => Promise<T>, makeRoom: () => void): Promise<T> {
  try {
    return await build();
  } catch (err) {
    console.warn('3D 場景沒蓋好，再試一次', err);
    makeRoom();
    await new Promise((r) => setTimeout(r, 1000));
    return build();
  }
}
