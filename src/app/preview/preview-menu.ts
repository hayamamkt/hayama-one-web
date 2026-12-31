import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { I18n } from '../core/i18n/i18n';
import { CHARMS, charmImage } from '../core/site/charms';
import { Daylight, type Hour } from '../core/site/daylight';
import { chat, hear, kokoMemory, talkedOut } from '../core/site/koko';
import { Mailbox } from '../core/site/mailbox';
import { Photos } from '../core/site/photos';
import { bestRuns, HOME_ISLAND } from '../core/site/ride';
import { PLACES, type PreviewPlace, previewHook } from './preview-hook';

interface Item {
  label: string;
  run: () => void | Promise<void>;
}
interface Section {
  title: string;
  items: Item[];
}

/** 等東西載好最多幾毫秒 */
const PATIENCE = 60_000;

/** 只給預覽：一個網址逛完所有新東西的選單。不要進正式版 */
@Component({
  selector: 'app-preview-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="tab" [attr.aria-expanded]="open()" (click)="open.set(!open())">
      {{ open() ? '✕ 收起' : '🧭 逛逛' }}
    </button>
    @if (open()) {
      <nav aria-label="預覽選單">
        @for (s of sections; track s.title) {
          <h2>{{ s.title }}</h2>
          <div>
            @for (item of s.items; track item.label) {
              <button type="button" (click)="pick(item)">{{ item.label }}</button>
            }
          </div>
        }
      </nav>
    }
    @if (note(); as n) {
      <p role="status">{{ n }}</p>
    }
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 70;
      top: 42%;
      left: 0;
      color: var(--ink);
      font-size: 14px;
    }
    button {
      border: 1px solid rgb(var(--ink-rgb) / 0.25);
      background: var(--paper);
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .tab {
      position: relative;
      z-index: 1;
      padding: 10px 12px;
      border-left: 0;
      border-radius: 0 14px 14px 0;
      background: var(--siroll-600);
      color: #fff;
      box-shadow: 0 4px 14px rgb(0 0 0 / 0.3);
    }
    nav {
      position: fixed;
      inset: 12px auto 12px 12px;
      overflow-y: auto;
      width: min(340px, calc(100vw - 24px));
      padding: 14px 16px 72px;
      border-radius: 18px;
      background: var(--paper);
      box-shadow: 0 12px 40px rgb(0 0 0 / 0.35);
    }
    [aria-expanded='true'] {
      position: fixed;
      bottom: 24px;
      left: 28px;
      border-radius: 14px;
    }
    h2 {
      margin: 14px 0 8px;
      font-size: 13px;
      opacity: 0.7;
    }
    h2:first-child {
      margin-top: 0;
    }
    div {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    div button {
      min-height: 40px;
      padding: 8px 12px;
      border-radius: 12px;
    }
    p {
      position: fixed;
      top: 76px;
      left: 50%;
      width: max-content;
      max-width: calc(100vw - 40px);
      margin: 0;
      padding: 10px 16px;
      border-radius: 14px;
      background: var(--ink);
      color: var(--paper);
      translate: -50%;
    }
  `,
})
export class PreviewMenu {
  private readonly i18n = inject(I18n);
  private readonly light = inject(Daylight);
  private readonly mailbox = inject(Mailbox);
  private readonly photos = inject(Photos);
  protected readonly open = signal(false);
  protected readonly note = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly sections: readonly Section[] = [
    {
      title: '先按這個',
      items: [
        { label: '🎒 給我照片和成績（換吊飾、掛秒數牌要用）', run: () => this.pack() },
        { label: '🎐 直接給我 3 個吊飾', run: () => this.charms(3) },
        { label: '🐒 摳摳的閒聊都聽過', run: () => this.heardAll() },
        { label: '↺ 吊飾和聊天從頭來', run: () => this.reset() },
      ],
    },
    {
      title: '本島：帶我去',
      items: [
        { label: '🎐 吊飾小舖、島民證', run: () => this.go('shop') },
        { label: '📮 信箱（全部的信）', run: () => this.letters() },
        { label: '⛲ 骰子廣場', run: () => this.go('plaza') },
        { label: '🕹️ 小螃蟹 1P', run: () => this.go('crab') },
        { label: '🐉 龍和塔', run: () => this.go('tower') },
        { label: '🦴 骨頭堆滿，哥布林來清', run: () => this.ride('bones', 'bones=5') },
        { label: '🪨 石頭怪', run: () => this.go('rock') },
        { label: '💎 寶箱怪山洞（按拍照）', run: () => this.go('cave') },
        { label: '🏝️ 首頁（點怪物、跟龍飛）', run: () => this.visit('') },
      ],
    },
    {
      title: '天色',
      items: [
        this.sky('☀️ 白天', 'day'),
        this.sky('🌇 夕陽', 'dusk'),
        this.sky('🌙 夜晚', 'night'),
        this.sky('🌅 日出', 'dawn'),
      ],
    },
    {
      title: '其他島和分店',
      items: [
        { label: '🗻 富士山島', run: () => this.visit('ride/fuji/?mode=tour&go=shop') },
        { label: '🗼 燈塔岬', run: () => this.visit('ride/cape/?mode=tour&go=shop') },
        { label: '🌻 向日葵島', run: () => this.visit('ride/sunflower/?mode=tour&go=shop') },
      ],
    },
    {
      title: '頁面',
      items: [
        { label: '隱私權說明', run: () => this.visit('privacy/') },
        { label: '刪除我的資料', run: () => this.visit('delete-data/') },
        { label: '島主的信件桌', run: () => this.visit('mailroom/?mailbox') },
      ],
    },
  ];

  constructor() {
    if (typeof location === 'undefined') return;
    const asked = new URLSearchParams(location.search).get('go');
    const to = PLACES.find((p) => p === asked);
    if (to) void this.guide(to);
  }

  protected async pick(item: Item): Promise<void> {
    this.open.set(false);
    await item.run();
  }

  // ---- 去哪裡 ----

  private visit(path: string): void {
    location.assign(`/${this.i18n.lang()}/${path}`);
  }

  private ride(to: PreviewPlace, more = ''): void {
    this.visit(`ride/${HOME_ISLAND}/?mode=tour&go=${to}${more && `&${more}`}`);
  }

  /** 人已經在本島騎車就直接搬過去，不用重新載入 */
  private go(to: PreviewPlace): void | Promise<void> {
    const here = location.pathname.includes(`/ride/${HOME_ISLAND}`) && previewHook.go;
    return here ? this.guide(to) : this.ride(to);
  }

  private async guide(to: PreviewPlace): Promise<void> {
    const until = Date.now() + PATIENCE;
    while (!previewHook.go?.(to)) {
      if (Date.now() > until) return this.say('還沒載好，等一下再按一次');
      this.say('載入中，等一下就帶你過去…');
      await new Promise((done) => setTimeout(done, 500));
    }
    previewHook.skipIntro?.();
    this.note.set('');
  }

  private letters(): void | Promise<void> {
    if (!previewHook.go) return this.ride('mailbox', 'mailbox=all');
    this.mailbox.open('all');
    return this.go('mailbox');
  }

  private sky(label: string, hour: Hour): Item {
    return { label, run: () => this.light.choose(hour) };
  }

  // ---- 準備東西 ----

  private async pack(): Promise<void> {
    this.say('準備中…');
    await this.photos.load();
    const now = Date.now();
    for (const [i, charm] of CHARMS.entries()) {
      const id = charm.cast[0]!;
      await this.photos.add({
        island: HOME_ISLAND,
        taken: now + i,
        image: await picture(charmImage(charm.id)),
        score: 80,
        notes: [],
        comment: null,
        subject: id,
        cast: [{ id, n: 1 }],
        stamp: null,
        shape: 'wide',
      });
    }
    bestRuns.offer(HOME_ISLAND, 118.8);
    location.reload();
  }

  private charms(n: number): void {
    localStorage.setItem('hayama.charms.v1', JSON.stringify(CHARMS.slice(0, n).map((c) => c.id)));
    localStorage.removeItem('hayama.resident.asked');
    location.reload();
  }

  private heardAll(): void {
    let { heard } = kokoMemory.get();
    while (!talkedOut(heard)) heard = hear(heard, chat(heard, 1, new Date()));
    kokoMemory.set({ heard, step: 0, truth: false });
    location.reload();
  }

  private reset(): void {
    for (const key of ['hayama.charms.v1', 'hayama.koko.v1', 'hayama.resident.asked'])
      localStorage.removeItem(key);
    location.reload();
  }

  private say(text: string): void {
    this.note.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.note.set(''), 4000);
  }
}

/** 假的照片：吊飾的圖放在橫的相紙中間 */
async function picture(src: string): Promise<Blob> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [600, 400];
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#bfe3d6';
  ctx.fillRect(0, 0, 600, 400);
  ctx.drawImage(img, 130, 30, 340, 340);
  return new Promise((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.85));
}
