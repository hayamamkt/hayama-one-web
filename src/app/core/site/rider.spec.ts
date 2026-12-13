import { riderUrl } from './rider';

describe('riderUrl', () => {
  it('名字換成模型網址', () => {
    expect(riderUrl('girl')).toBe('/models/ride/riders/girl.glb');
    expect(riderUrl('girl-22')).toBe('/models/ride/riders/girl-22.glb');
  });

  it('沒給、或名字怪怪的就用原本的騎士', () => {
    expect(riderUrl(null)).toBeNull();
    expect(riderUrl('')).toBeNull();
    expect(riderUrl('../bike')).toBeNull();
    expect(riderUrl('https://evil.example/x')).toBeNull();
    expect(riderUrl('Girl')).toBeNull();
  });
});
