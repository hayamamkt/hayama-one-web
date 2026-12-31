import { TestBed } from '@angular/core/testing';
import { Sfx } from './sfx';

/** 假的喇叭：只記下每一聲用哪個檔、多快、多大聲 */
class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  played: { file: string; speed: number; peak: number }[] = [];
  resume = async () => {};
  decodeAudioData = async (file: unknown) => file;
  createGain = () => ({
    gain: { value: 1, setTargetAtTime: () => {} },
    connect: (to: unknown) => to,
  });
  createBufferSource = () => {
    const src = {
      buffer: '',
      playbackRate: { value: 1 },
      peak: 0,
      connect: (gain: { gain: { value: number } }) => ((src.peak = gain.gain.value), gain),
      start: () =>
        this.played.push({ file: src.buffer, speed: src.playbackRate.value, peak: src.peak }),
      stop: () => {},
    };
    return src;
  };
}

describe('噗溜的嗓音', () => {
  let ctx: FakeContext;
  let sfx: Sfx;
  let fetched: string[];
  let ok = true;
  const settle = () => new Promise((r) => setTimeout(r));

  beforeEach(async () => {
    ok = true;
    fetched = [];
    ctx = new FakeContext();
    vi.stubGlobal(
      'AudioContext',
      vi.fn(function () {
        return ctx;
      }),
    );
    vi.stubGlobal('fetch', async (file: string) => {
      fetched.push(file);
      return { ok, arrayBuffer: async () => file };
    });
    sfx = TestBed.inject(Sfx);
    document.dispatchEvent(new Event('pointerup'));
    await settle();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('點了才下載，只下載一次，每一聲音高差一點點', async () => {
    expect(fetched).toEqual([]);
    for (let i = 0; i < 3; i++) {
      sfx.play('puliu');
      await settle();
    }
    expect(fetched).toEqual(['/sfx/puliu.wav']);
    expect(ctx.played.map((p) => p.speed)).toEqual([1, 0.96, 1.04]);
  });

  it('夢話小聲，但不壓低', async () => {
    sfx.play('puliu');
    sfx.play('puliuAsleep');
    await settle();
    const [awake, asleep] = ctx.played;
    expect(asleep.file).toBe('/sfx/puliu-asleep.wav');
    expect(asleep.speed).toBe(1);
    expect(asleep.peak).toBeLessThan(awake.peak);
  });

  it('沒下載到就安靜，下次點再試', async () => {
    ok = false;
    sfx.play('puliu');
    await settle();
    expect(ctx.played).toEqual([]);
    ok = true;
    sfx.play('puliu');
    await settle();
    expect(ctx.played.length).toBe(1);
  });
});
