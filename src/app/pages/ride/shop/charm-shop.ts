import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { type Charm, CharmCase, charmsOf } from '../../../core/site/charms';
import {
  CHAT,
  kokoMemory,
  ledger,
  nextSay,
  sayOf,
  type SealedA,
  sealedA,
  type SealedB,
  sealedB,
  talkedOut,
} from '../../../core/site/koko';
import { GRUDGES, type KokoTopic } from '../../../core/site/koko-lines';
import { isBug } from '../../../core/site/photo-score';
import { Photos } from '../../../core/site/photos';
import { BRANCH, branchOf } from '../../../core/site/koko-branch';
import { isOpenIsland, type RideIsland } from '../../../core/site/ride';
import { loadState } from '../../../core/site/wish-store';
import { CharmPic } from '../../../shared/charms/charm-pic';
import { Sfx } from '../../../shared/sfx/sfx';
import type { SampleState, StallSpots } from '../three/koko-stall';

/** 後面的島：鏡頭停在攤子前面，摳摳和吊飾都是真的模型 */
export interface CharmStage {
  /** 屋簷下的吊飾哪些能換 */
  serve(states: Readonly<Record<string, SampleState>>): void;
  /** 摳摳講話；away 是轉過去背對著你 */
  say(away: boolean): void;
  give(id: string, onSound: () => void): Promise<void>;
  skip(): void;
  /** 分店店長的變裝掉下來 */
  slip(): void;
}

/** 放著不理牠多久會自言自語 */
const IDLE = 22_000;
/** 講一句話，嘴巴張多久 */
const TALK = 1_400;

/**
 * 碼頭的吊飾小舖：站在攤子前面，拿拍到怪物的照片跟摳摳換吊飾，照片不會收走，一種只能換一個。
 * 摳摳和屋簷下的吊飾是島上的模型（three/koko-stall.ts），這裡只有對話泡泡、底下的一小排東西，
 * 和疊在模型上面看不見的按鈕（位置由場景算，鍵盤和報讀也靠它們）。
 * 離島的分店（koko-branch.ts）店長變了裝，不承認自己是摳摳：換吊飾一樣，聊天的內容不一樣。
 * 模型沒載到（flat）就改用摳摳的大頭照和吊飾的小圖，一樣換得到。
 */
@Component({
  selector: 'app-charm-shop',
  imports: [CharmPic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './charm-shop.html',
  styleUrl: './charm-shop.css',
})
export class CharmShop {
  protected readonly i18n = inject(I18n);
  protected readonly box = inject(CharmCase);
  private readonly photos = inject(Photos);
  private readonly sfx = inject(Sfx);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly island = input.required<RideIsland>();
  /** 有成績可以掛牌子 */
  readonly canHang = input(false);
  readonly stage = input<CharmStage>();
  /** 摳摳和吊飾在畫面上的哪裡；鏡頭還在動是 null */
  readonly spots = input<StallSpots | null>(null);
  /** 沒有 3D 的小舖可以看 */
  readonly flat = input(false);
  /** 剛從秒數牌回來要說的話 */
  readonly greet = input<KokoTopic>('enter');
  readonly closed = output<void>();
  readonly plate = output<void>();

  /** 離島的分店；本店是 null */
  protected readonly branch = computed(() => branchOf(this.island()));
  protected readonly asks = BRANCH;
  /** 店長的話和否認的藉口各講到第幾句 */
  private chatted = 0;
  private denied = 0;
  /** 在分店聽過哪幾句，離開就忘 */
  private heardHere: readonly string[] = [];

  private memory = kokoMemory.get();
  /** 摳摳正在講的話 */
  protected readonly line = signal('');
  /** 轉過去背對著你 */
  protected readonly away = signal(false);
  /** 每講一句加一，單數雙數換著播點頭 */
  protected readonly beat = signal(0);
  /** 摳摳的大頭照（tools/koko/ 拍的）：平常、講話、換到吊飾、背對著你 */
  protected readonly faces = ['smile', 'talk', 'happy', 'back'] as const;
  /** 衣服一天一個顏色，跟島上的摳摳一樣 */
  protected readonly day = new Date().getDay();
  private readonly talking = signal(false);
  protected readonly face = computed((): (typeof this.faces)[number] => {
    if (this.away()) return 'back';
    if (this.fresh()) return 'happy';
    return this.talking() ? 'talk' : 'smile';
  });
  protected readonly truth = signal(this.memory.truth);
  /** 摳摳正在掏：面板先讓開，看得到後面的島 */
  protected readonly watching = signal(false);
  /** 剛換到的吊飾 */
  protected readonly fresh = signal<{ id: string; name: string } | null>(null);
  /** 接著要講完的幾句（一次點一下） */
  private queue: string[] = [];
  protected readonly b = signal<SealedB | null>(null);
  protected readonly gifted = computed(() => {
    const b = this.b();
    return !!b && this.box.has(b.id);
  });
  protected readonly caught = signal(false);

  protected readonly charms = computed(() => charmsOf(this.island()));
  /** 還能換吊飾的照片，新的在前面；一張照片拍到兩隻，兩種都能換 */
  protected readonly offers = computed(() =>
    [...this.photos.all().values()]
      .filter((p) => isOpenIsland(p.island))
      .flatMap((photo) => this.box.tradable(photo).map((charm) => ({ photo, charm })))
      .filter(({ charm }) => this.charms().includes(charm))
      .sort((a, b) => b.photo.taken - a.photo.taken),
  );
  /** 每種吊飾：換過了、可以換、還沒拍到 */
  protected readonly states = computed(() => {
    const ready = new Set(this.offers().map((o) => o.charm.id));
    return Object.fromEntries(
      this.charms().map((c): [string, SampleState] => [
        c.id,
        this.box.has(c.id) ? 'got' : ready.has(c.id) ? 'ready' : 'locked',
      ]),
    );
  });
  /** 挑了哪一種：底下只排拍到牠的照片 */
  protected readonly picked = signal<Charm | null>(null);
  protected readonly choices = computed(() => {
    const id = this.picked()?.id;
    return this.offers().filter((o) => o.charm.id === id);
  });
  private idle: ReturnType<typeof setTimeout> | undefined;
  private hush: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => this.stage()?.serve(this.states()));
    afterNextRender(async () => {
      this.dialog().nativeElement.showModal();
      await this.photos.load();
      if (this.branch()) return this.chat();
      if (talkedOut(this.memory.heard) || this.box.owned().length > this.charms().length)
        await this.openB();
      const topic = this.greet();
      if (topic === 'enter' && this.bringsBug()) return this.topic('bug');
      this.topic(topic === 'enter' && !this.offers().length ? this.quietTopic() : topic);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.idle);
      clearTimeout(this.hush);
    });
  }

  /** 帶了蟲的照片來：摳摳怕蟲，每次進門唸一句，三句唸完就習慣了 */
  private bringsBug(): boolean {
    return (
      this.memory.heard.length > 0 && // 第一次來還是先說歡迎
      nextSay(['bug'], this.memory.heard).fresh &&
      [...this.photos.all().values()].some((p) => p.cast.some((m) => isBug(m.id)))
    );
  }

  /** 沒有照片可以換：第一次來還是先說歡迎 */
  private quietTopic(): KokoTopic {
    if (!this.memory.heard.length) return 'enter';
    return this.box.count(this.island()) ? 'enter' : 'empty';
  }

  /** 點摳摳：先把話講完，再聊下一句 */
  protected async talk(): Promise<void> {
    this.fresh.set(null);
    const next = this.queue.shift();
    if (next) return this.say(next);
    if (this.branch()) return this.chat();
    if (!talkedOut(this.memory.heard)) return this.topic(...CHAT);
    await this.openB();
    const b = this.b();
    const step = b?.steps[this.memory.step];
    if (!b || !step || this.gifted()) return this.topic(...CHAT);
    this.remember({ step: this.memory.step + 1 });
    this.away.set(!!step.away);
    this.say(step.say[this.i18n.lang()]);
    if (step.gift) this.receive(b.id, b.name[this.i18n.lang()]);
  }

  /** 分店的店長聊天：一句接一句，輪完從頭 */
  private chat(): void {
    const lines = this.branch()!.enter[this.i18n.lang()];
    this.say(lines[this.chatted++ % lines.length]!);
  }

  /** 「你是摳摳吧？」：藉口一句比一句薄弱，最後一句變裝掉下來 */
  protected accuse(): void {
    this.fresh.set(null);
    const lines = this.branch()!.deny[this.i18n.lang()];
    const at = this.denied++ % lines.length;
    this.say(lines[at]!);
    if (at === lines.length - 1) this.stage()?.slip();
  }

  /** 問了只回一句的 */
  protected answer(line: 'early' | 'why'): void {
    this.fresh.set(null);
    this.say(BRANCH[line][this.i18n.lang()]);
  }

  protected async why(): Promise<void> {
    this.fresh.set(null);
    if (!this.box.complete()) return this.topic('why');
    const a = await this.openA();
    if (!a) return this.topic('why');
    const [first, ...rest] = a.story.map((s) => s[this.i18n.lang()]);
    this.queue = rest;
    this.say(first!);
    this.remember({ truth: true });
    this.truth.set(true);
  }

  /** 問骰子廣場那箱骰子的帳 */
  protected askDice(): void {
    this.fresh.set(null);
    this.away.set(false);
    const [first, ...rest] = ledger(loadState().dice, this.i18n.lang());
    this.queue = rest;
    this.say(first!);
  }

  protected async frame(): Promise<void> {
    const a = await this.openA();
    if (a) this.say(a.frame[this.truth() ? 1 : 0][this.i18n.lang()]);
  }

  /** 拆穿牠 */
  protected catchOut(ones = false): void {
    const b = this.b();
    if (!b) return;
    const [first, ...rest] = (ones ? b.ones : b.caught).map((s) => s[this.i18n.lang()]);
    this.queue = rest;
    this.caught.set(true);
    this.say(first!);
  }

  protected async trade({ charm }: { charm: Charm }): Promise<void> {
    if (this.watching()) return;
    this.picked.set(null);
    if (!this.box.collect(charm.id)) return this.topic('again');
    this.watching.set(true);
    await this.stage()?.give(charm.id, () => this.sfx.play('pull'));
    this.watching.set(false);
    const lang = this.i18n.lang();
    this.topic('trade');
    this.queue = [GRUDGES[charm.id]?.[lang] ?? ''].filter(Boolean);
    if (this.branch()) this.queue.push(BRANCH.cover[lang]);
    if (this.box.complete()) {
      const { key } = nextSay(['complete'], this.memory.heard);
      this.queue.push(sayOf(key, lang));
    }
    this.fresh.set({ id: charm.id, name: charm.name[lang] });
  }

  /** 點吊飾：可以換的就把照片排出來；換過的、還沒拍到的，摳摳唸兩句 */
  protected pick(charm: Charm): void {
    const state = this.states()[charm.id];
    this.fresh.set(null);
    this.picked.set(state === 'ready' ? charm : null);
    if (state === 'ready') this.sfx.play('choose');
    else this.topic(state === 'got' ? 'again' : 'empty');
  }

  /** Esc：正在挑照片就先放下，不然就離開 */
  protected escape(e: Event): void {
    if (!this.picked()) return;
    e.preventDefault();
    this.picked.set(null);
  }

  protected leave(): void {
    this.dialog().nativeElement.close();
  }

  /** 看牠掏到一半，點哪裡都是跳過 */
  protected skip(): void {
    if (this.watching()) this.stage()?.skip();
  }

  private receive(id: string, name: string): void {
    this.box.collect(id);
    this.fresh.set({ id, name });
    this.sfx.play('card');
  }

  private topic(...topics: KokoTopic[]): void {
    // 在分店聽到的不算數：本店的摳摳不承認那是牠
    const heard = this.branch() ? this.heardHere : this.memory.heard;
    const { key } = nextSay(topics, heard);
    if (this.branch()) this.heardHere = [...heard, key];
    else if (!heard.includes(key)) this.remember({ heard: [...heard, key] });
    this.away.set(false);
    this.queue = [];
    this.say(sayOf(key, this.i18n.lang()));
  }

  private say(line: string): void {
    this.line.set(line);
    this.beat.update((n) => n + 1);
    this.sfx.play('bell');
    this.stage()?.say(this.away());
    this.talking.set(true);
    clearTimeout(this.hush);
    this.hush = setTimeout(() => this.talking.set(false), TALK);
    clearTimeout(this.idle);
    this.idle = setTimeout(() => !this.queue.length && this.topic('idle'), IDLE);
  }

  private remember(m: Partial<typeof this.memory>): void {
    this.memory = { ...this.memory, ...m };
    kokoMemory.set(this.memory);
  }

  private a: SealedA | null = null;
  private async openA(): Promise<SealedA | null> {
    return (this.a ??= await sealedA().catch(() => null));
  }
  private async openB(): Promise<void> {
    if (!this.b()) this.b.set(await sealedB().catch(() => null));
  }
}
