import { puliuVoice, VOICE_RATE } from './puliu-voice';

describe('噗溜的嗓音', () => {
  const wave = puliuVoice();
  /** 第 from 到 to 秒多大聲 */
  const loud = (from: number, to: number) => {
    const part = wave.slice(from * VOICE_RATE, to * VOICE_RATE);
    return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
  };

  it('不到一秒，不破音，每次算出來都一樣', () => {
    expect(wave.length / VOICE_RATE).toBeLessThan(1);
    expect(wave.every((v) => Math.abs(v) <= 1)).toBe(true);
    expect(puliuVoice()).toEqual(wave);
  });

  it('兩個音節：ㄨ 和 ㄡ 響，中間的ㄌ悶一下，尾巴收乾淨', () => {
    expect(loud(0.12, 0.2)).toBeGreaterThan(loud(0.25, 0.28));
    expect(loud(0.4, 0.5)).toBeGreaterThan(loud(0.25, 0.28));
    expect(Math.abs(wave[wave.length - 1])).toBeLessThan(0.02);
  });
});
