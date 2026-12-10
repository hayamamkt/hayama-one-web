/** 一首可以無限循環的歌：播放器每次叫它排一小節 */
export interface Song {
  readonly bpm: number;
  /** 排第 index 小節（從 0 起算，一直往上數），t 是這小節開始的時間 */
  bar(index: number, t: number): void;
}
