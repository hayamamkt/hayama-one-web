import type { WebGLRenderer } from 'three';

/** 等到 ms 毫秒還沒來就不等了，回傳 null */
export function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  const bell = new Promise<null>((done) => (timer = setTimeout(() => done(null), ms)));
  return Promise.race([work, bell]).finally(() => clearTimeout(timer));
}

/** 有沒有都能騎的東西（貼圖、稻草人）：必要的都到了以後，再等 ms 毫秒就不等了 */
export function notLongAfter<T>(
  essentials: Promise<unknown>,
  work: Promise<T>,
  ms: number,
): Promise<T | null> {
  return Promise.race([work, essentials.then(() => within(work, ms))]);
}

/**
 * 等送去編的著色器編好，最多等 ms 毫秒。
 *
 * 不用 Three.js 的 compileAsync：它沒有期限，顯示卡一直不回報「編好了」就永遠等下去，
 * 騎車頁會停在載入畫面。沒等到也沒關係，真的要畫的時候會自己等，只是頓一下。
 */
export async function shadersReady(
  renderer: WebGLRenderer,
  ms: number,
  onProgress?: (ratio: number) => void,
): Promise<void> {
  const until = performance.now() + ms;
  for (;;) {
    const programs = (renderer.info.programs ?? []) as unknown as { isReady(): boolean }[];
    const ready = programs.filter((p) => p.isReady()).length;
    onProgress?.(programs.length ? ready / programs.length : 1);
    if (ready === programs.length || performance.now() >= until) return;
    await new Promise((done) => setTimeout(done, 30));
  }
}
