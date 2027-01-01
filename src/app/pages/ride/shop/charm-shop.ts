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
import type { Lang } from '../../../core/i18n/langs';
import { type Charm, CharmCase, charmsOf } from '../../../core/site/charms';
import {
  chat,
  greeting,
  hear,
  isExtra,
  kokoMemory,
  nextSay,
  pickNext,
  sayOf,
  type SealedA,
  sealedA,
  type SealedB,
  sealedB,
  talkedOut,
  type Topic,
} from '../../../core/site/koko';
import { GRUDGES, type KokoTopic } from '../../../core/site/koko-lines';
import { isBug } from '../../../core/site/photo-score';
import { Photos } from '../../../core/site/photos';
import { BRANCH, branchOf } from '../../../core/site/koko-branch';
import { Residents } from '../../../core/site/resident';
import type { RideIsland } from '../../../core/site/ride';
import { loadState } from '../../../core/site/wish-store';
import { CharmPic } from '../../../shared/charms/charm-pic';
import { Sfx } from '../../../shared/sfx/sfx';
import type { StallSpots } from '../three/koko-stall';

/** 後面的島：鏡頭停在攤子前面，摳摳和吊飾都是真的模型 */
export interface CharmStage {
  /** 摳摳講話；away 是轉過去背對著你 */
  say(away: boolean): void;
  give(id: string, onSound: () => void): Promise<void>;
  skip(): void;
  /** 分店店長的變裝掉下來 */
  slip(): void;
  /** 走過去看旁邊的洞、回到櫃檯；回傳現在是不是站在洞口 */
  peek(on: boolean): boolean;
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
  protected readonly residents = inject(Residents);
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
  /** 一進來就先去看旁邊的洞 */
  readonly toHole = input(false);
  /** 島民證開放辦理了 */
  readonly resident = input(false);
  readonly closed = output<void>();
  /** 辦島民證、看自己的證 */
  readonly card = output<void>();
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
  /** 這次來點了摳摳幾下 */
  private taps = 0;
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
  /** 摳摳正在問要不要辦島民證 */
  protected readonly offering = signal(false);
  /** 摳摳正在掏：面板先讓開，看得到後面的島 */
  protected readonly watching = signal(false);
  /** 站在旁邊的洞口 */
  protected readonly peeking = signal(false);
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
  protected readonly offers = computed(() =>
    this.box.offers(this.photos.all().values(), this.island()),
  );
  protected readonly states = computed(() =>
    this.box.states(this.photos.all().values(), this.island()),
  );
  /** 挑了哪一種：底下只排拍到牠的照片 */
  protected readonly picked = signal<Charm | null>(null);
  /** 這座島的吊飾全部換到了 */
  protected readonly complete = computed(() => this.charms().every((c) => this.box.has(c.id)));
  protected readonly choices = computed(() => {
    const id = this.picked()?.id;
    return this.offers().filter((o) => o.charm.id === id);
  });
  private idle: ReturnType<typeof setTimeout> | undefined;
  private hush: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(async () => {
      this.dialog().nativeElement.showModal();
      await this.photos.load();
      if (this.branch()) return this.chat();
      if (this.toHole() && this.peek()) return;
      if (talkedOut(this.memory.heard) || (this.box.complete() && this.box.owned().some(isExtra)))
        await this.openB();
      const topic = this.greet();
      if (topic !== 'enter') return this.topic(topic);
      if (this.offer()) return;
      if (this.bringsBug()) return this.topic('bug');
      const idle = !this.offers().length && !this.box.count(this.island());
      this.topic(greeting(this.memory.heard, new Date(), idle ? 'empty' : 'enter'));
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
      !this.memory.heard.includes(nextSay(['bug'], this.memory.heard)) &&
      [...this.photos.all().values()].some((p) => p.cast.some((m) => isBug(m.id)))
    );
  }

  /** 換到第 3 個吊飾：問一次要不要辦島民證，之後就不再問 */
  private offer(): boolean {
    if (this.branch() || !this.resident() || !this.residents.shouldAsk()) return false;
    this.residents.askedOnce();
    this.offering.set(true);
    this.topic('offer');
    return true;
  }

  /** 先不辦 */
  protected pass(): void {
    this.offering.set(false);
    this.topic('pass');
  }

  /** 收下剛換到的吊飾，看看還能換什麼 */
  protected next(): void {
    this.fresh.set(null);
    this.offer();
  }

  /** 點摳摳：先把話講完，再聊下一句 */
  protected async talk(): Promise<void> {
    this.fresh.set(null);
    const next = this.queue.shift();
    if (next) return this.say(next);
    if (this.branch()) return this.chat();
    if (!talkedOut(this.memory.heard)) return this.smallTalk();
    await this.openB();
    const b = this.b();
    const step = b?.steps[this.memory.step];
    if (!b || !step || this.gifted()) return this.smallTalk();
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
    // 聽過了：再問先講別的，過一陣子才肯重講一次
    const again = this.truth() ? this.fromSealed('after', [...a.after, null]) : null;
    if (again) return this.say(again);
    const [first, ...rest] = a.story.map((s) => s[this.i18n.lang()]);
    this.queue = rest;
    this.say(first!);
    this.remember({ truth: true });
    this.truth.set(true);
  }

  /** 走過去看旁邊的洞：先不講話，等客人問 */
  protected peek(): boolean {
    this.peeking.set(!!this.stage()?.peek(true));
    if (!this.peeking()) return false;
    this.fresh.set(null);
    this.away.set(false);
    this.queue = [];
    this.line.set('');
    clearTimeout(this.idle);
    return true;
  }

  /** 回到櫃檯前面 */
  protected unpeek(): void {
    this.stage()?.peek(false);
    this.peeking.set(false);
    this.topic(this.offers().length ? 'enter' : 'empty');
  }

  /** 站在洞口問：這是什麼？ */
  protected askHole(): void {
    this.topic('hole');
  }

  /** 問骰子廣場那箱骰子的帳 */
  protected askDice(): void {
    this.fresh.set(null);
    const { dice } = loadState();
    if (!dice) return this.topic('none');
    this.topic('owe');
    this.queue = [this.nextLine('count').replace('{n}', String(dice))];
  }

  protected async frame(): Promise<void> {
    const a = await this.openA();
    const k = this.truth() ? 1 : 0;
    if (a) this.say(this.fromSealed(`frame${k}`, a.frame[k])!);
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
    if (this.box.complete()) this.queue.push(this.nextLine('complete'));
    this.fresh.set({ id: charm.id, name: charm.name[lang] });
  }

  /** 點吊飾：可以換的就把照片排出來；換過的，摳摳聊聊那一隻；還沒拍到的不說是誰 */
  protected pick(charm: Charm): void {
    const state = this.states()[charm.id];
    this.fresh.set(null);
    this.offering.set(false);
    this.picked.set(state === 'ready' ? charm : null);
    if (state === 'ready') this.sfx.play('choose');
    else if (state === 'got') this.topic(`got_${charm.id}`, 'again');
    else this.topic('locked');
  }

  /** Esc：正在挑照片就先放下，在洞口就回櫃檯，不然就離開 */
  protected escape(e: Event): void {
    if (!this.picked() && !this.peeking()) return;
    e.preventDefault();
    if (this.peeking()) this.unpeek();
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

  private topic(...topics: Topic[]): void {
    this.tell(nextSay(topics, this.branch() ? this.heardHere : this.memory.heard));
  }

  private smallTalk(): void {
    this.tell(chat(this.memory.heard, ++this.taps, new Date()));
  }

  private tell(key: string): void {
    this.away.set(false);
    this.queue = [];
    this.say(this.note(key));
  }

  /** 這個話題的下一句（先不講出來） */
  private nextLine(topic: Topic): string {
    return this.note(nextSay([topic], this.memory.heard));
  }

  /** 記得講過這一句。在分店聽到的不算數：本店的摳摳不承認那是牠 */
  private note(key: string): string {
    if (this.branch()) this.heardHere = hear(this.heardHere, key);
    else this.remember({ heard: hear(this.memory.heard, key) });
    return sayOf(key, this.i18n.lang());
  }

  /** 另外放的那幾句裡輪到哪一句 */
  private fromSealed<T extends Record<Lang, string> | null>(
    name: string,
    lines: T[],
  ): string | null {
    const key = pickNext(
      lines.map((_, i) => `${name}.${i}`),
      this.memory.heard,
    );
    this.remember({ heard: hear(this.memory.heard, key) });
    return lines[Number(key.split('.')[1])]?.[this.i18n.lang()] ?? null;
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
