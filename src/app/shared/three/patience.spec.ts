import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notLongAfter, shadersReady, within } from './patience';

const never = new Promise<string>(() => {});
const rendererWith = (...ready: (() => boolean)[]) =>
  ({ info: { programs: ready.map((isReady) => ({ isReady })) } }) as unknown as WebGLRenderer;

describe('耐心', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('within：來得及就給，一直不來就是 null', async () => {
    expect(await within(Promise.resolve('到了'), 1000)).toBe('到了');
    const late = within(never, 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await late).toBeNull();
  });

  it('notLongAfter：必要的還沒到就一直等，到了才開始倒數', async () => {
    let arrive = () => {};
    const essentials = new Promise<void>((done) => (arrive = done));
    const done = vi.fn();
    void notLongAfter(essentials, never, 1000).then(done);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(done).not.toHaveBeenCalled();
    arrive();
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toHaveBeenCalledWith(null);
  });

  it('shadersReady：顯示卡一直不回報，時間到了照樣往下走', async () => {
    const done = vi.fn();
    const progress = vi.fn();
    void shadersReady(
      rendererWith(
        () => true,
        () => false,
      ),
      5000,
      progress,
    ).then(done);
    await vi.advanceTimersByTimeAsync(4900);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalled();
    expect(progress).toHaveBeenLastCalledWith(0.5);
  });
});
