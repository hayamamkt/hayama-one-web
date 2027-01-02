/// <reference types="node" />
import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type RideIsland, rideModel } from '../../../core/site/ride';
import { ISLAND_BYTES, LoadProgress } from './load-progress';

const bytes = (loaded: number) => ({ loaded }) as ProgressEvent;

describe('載入進度', () => {
  it.each(Object.entries(ISLAND_BYTES))('%s 記的檔案大小跟現在的模型差不到一成', (island, size) => {
    const model = `public${rideModel(island as RideIsland)}`;
    const real = statSync(`${model}.glb`).size + statSync(`${model}.plants.glb`).size;
    expect(Math.abs(real - size) / real).toBeLessThan(0.1);
  });

  it('兩個檔加起來算，只往前、不超過下載那一段', () => {
    const seen: number[] = [];
    const p = new LoadProgress(1000, (r) => seen.push(r));
    p.track('a')(bytes(500));
    p.track('b')(bytes(400));
    p.track('a')(bytes(900)); // 比記的還大
    p.track('b')(bytes(300));
    p.arrived();
    p.built();
    p.shaders(0.5);
    p.shaders(1);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen[0]).toBeCloseTo(0.425);
    expect(seen[2]).toBeCloseTo(0.85);
    expect(seen.at(-1)).toBe(1);
  });
});
