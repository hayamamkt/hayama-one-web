import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../../core/i18n/i18n';
import { type Charm, CharmCase, CHARMS } from '../../../core/site/charms';
import {
  CHAT,
  kokoMemory,
  nextSay,
  sayOf,
  type SealedA,
  sealedA,
  type SealedB,
  sealedB,
  talkedOut,
} from '../../../core/site/koko';
import { GRUDGES, type KokoTopic } from '../../../core/site/koko-lines';
import { type Photo, Photos } from '../../../core/site/photos';
import type { RideIsland } from '../../../core/site/ride';
import { CharmPic } from '../../../shared/charms/charm-pic';
import { Sfx } from '../../../shared/sfx/sfx';

/** 面板後面的島：摳摳在那裡掏吊飾 */
export interface CharmStage {
  give(id: string, onSound: () => void): Promise<void>;
  skip(): void;
}

/** 放著不理牠多久會自言自語 */
const IDLE = 22_000;
/** 講一句話，嘴巴張多久 */
const TALK = 1_400;

/**
 * 碼頭的吊飾小舖：拿拍到怪物的照片跟摳摳換吊飾，照片不會收走，一種只能換一個。
 * 上面是摳摳和牠講的話（點牠會一直聊），中間是可以換的照片，下面是這座島的吊飾。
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
  /** 剛從秒數牌回來要說的話 */
  readonly greet = input<KokoTopic>('enter');
  readonly closed = output<void>();
  readonly plate = output<void>();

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

  protected readonly charms = computed(() => CHARMS.filter((c) => c.island === this.island()));
  /** 還能換吊飾的照片，新的在前面；一張照片拍到兩隻，換完一隻還會留著 */
  protected readonly offers = computed(() =>
    [...this.photos.all().values()]
      .filter((p) => p.island === this.island())
      .map((photo) => ({ photo, charm: this.box.tradable(photo)[0] }))
      .filter((o): o is { photo: Photo; charm: Charm } => !!o.charm)
      .sort((a, b) => b.photo.taken - a.photo.taken),
  );
  private idle: ReturnType<typeof setTimeout> | undefined;
  private hush: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(async () => {
      this.dialog().nativeElement.showModal();
      await this.photos.load();
      if (talkedOut(this.memory.heard) || this.box.owned().length > this.charms().length)
        await this.openB();
      const topic = this.greet();
      this.topic(topic === 'enter' && !this.offers().length ? this.quietTopic() : topic);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.idle);
      clearTimeout(this.hush);
    });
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
    if (!this.box.collect(charm.id)) return this.topic('again');
    this.watching.set(true);
    await this.stage()?.give(charm.id, () => this.sfx.play('pull'));
    this.watching.set(false);
    const lang = this.i18n.lang();
    this.topic('trade');
    this.queue = [GRUDGES[charm.id]?.[lang] ?? ''].filter(Boolean);
    if (this.box.complete()) {
      const { key } = nextSay(['complete'], this.memory.heard);
      this.queue.push(sayOf(key, lang));
    }
    this.fresh.set({ id: charm.id, name: charm.name[lang] });
  }

  /** 點自己已經有的吊飾：同一種又來換 */
  protected poke(id: string): void {
    this.topic(this.box.has(id) ? 'again' : 'empty');
  }

  protected leave(): void {
    this.dialog().nativeElement.close();
  }

  protected backdrop(e: MouseEvent): void {
    if (this.watching()) return this.stage()?.skip();
    if (e.target === this.dialog().nativeElement) this.leave();
  }

  private receive(id: string, name: string): void {
    this.box.collect(id);
    this.fresh.set({ id, name });
    this.sfx.play('card');
  }

  private topic(...topics: KokoTopic[]): void {
    const { key } = nextSay(topics, this.memory.heard);
    if (!this.memory.heard.includes(key)) this.remember({ heard: [...this.memory.heard, key] });
    this.away.set(false);
    this.queue = [];
    this.say(sayOf(key, this.i18n.lang()));
  }

  private say(line: string): void {
    this.line.set(line);
    this.beat.update((n) => n + 1);
    this.sfx.play('bell');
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
