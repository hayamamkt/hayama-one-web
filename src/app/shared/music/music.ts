import { Injectable, signal } from '@angular/core';
import type { IslandMusic, Track } from './player';

/**
 * 全站共用的背景音樂：首頁和出海騎車都有一顆音樂鈕，開著換頁也不會斷（服務一直活著，播放器不拆）。
 * 要使用者按了才會響（瀏覽器規定），播放器的程式也等到那時才載入。
 */
@Injectable({ providedIn: 'root' })
export class Music {
  readonly on = signal(false);
  /** 正在播的歌：顯示歌名，也是免費方案要求的「Made with …」標註 */
  readonly track = signal<Track | null>(null);

  private player: IslandMusic | null = null;
  private night = false;

  async toggle(): Promise<void> {
    if (this.on()) {
      this.on.set(false);
      this.player?.stop();
      return;
    }
    this.on.set(true);
    if (!this.player) {
      // AudioContext 要在點擊的當下建立，之後才去載入播放器
      const ctx = new AudioContext();
      const { IslandMusic } = await import('./player');
      this.player = new IslandMusic(ctx, (track) => this.track.set(track));
    }
    if (this.on()) await this.player.start(this.night);
  }

  /** 日夜切換：白天搖擺爵士、晚上 city pop（沒在播也記著，開的時候播對的那一邊） */
  setNight(night: boolean): void {
    this.night = night;
    this.player?.setMood(night);
  }
}
