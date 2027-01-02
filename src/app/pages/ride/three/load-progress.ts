import type { RideIsland } from '../../../core/site/ride';

/**
 * 島的兩個模型檔（地形、植物）解開後一共多大（byte）。伺服器壓縮過才送，不會說檔案多大，
 * 瀏覽器算不出百分比，只好自己記。島重建後差太多的話 load-progress.spec.ts 會提醒
 */
export const ISLAND_BYTES: Record<RideIsland, number> = {
  home: 3_596_000,
  fuji: 1_514_000,
  cape: 1_321_000,
  sunflower: 1_696_000,
};

/** 走到哪一步算幾成：下載島、其他必要的檔案到齊、島擺好；剩下的是編著色器 */
const DOWNLOADED = 0.85;
const ARRIVED = 0.9;
const BUILT = 0.93;

/** 載入騎車場景的進度（0～1），只會往前 */
export class LoadProgress {
  private readonly got = new Map<string, number>();
  private last = -1;

  constructor(
    private readonly total: number,
    private readonly report: (ratio: number) => void,
  ) {}

  /** 給載入器的進度回報：這個檔案下載了多少 */
  readonly track =
    (file: string) =>
    (e: ProgressEvent): void => {
      this.got.set(file, e.loaded);
      const sum = [...this.got.values()].reduce((a, b) => a + b, 0);
      this.to(DOWNLOADED * Math.min(1, sum / this.total));
    };

  arrived(): void {
    this.to(ARRIVED);
  }

  built(): void {
    this.to(BUILT);
  }

  readonly shaders = (ratio: number): void => this.to(BUILT + (1 - BUILT) * ratio);

  private to(ratio: number): void {
    if (ratio <= this.last) return;
    this.last = ratio;
    this.report(ratio);
  }
}
