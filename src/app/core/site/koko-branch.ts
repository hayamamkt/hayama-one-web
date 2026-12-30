import type { Lang } from '../i18n/langs';
import { HOME_ISLAND, type RideIsland } from './ride';

/**
 * 離島的吊飾分店：每座島碼頭都有一家，店長都說自己不是摳摳，只是剛好長得很像、掛同一顆鈴鐺。
 * 同一隻模型換配件（three/koko-disguise.ts）和名字，換吊飾的規矩跟本店一樣。
 */
export type Disguise = 'mustache' | 'shades' | 'straw';

type Say = Readonly<Record<Lang, string>>;
type Lines = Readonly<Record<Lang, readonly string[]>>;

export interface Branch {
  readonly look: Disguise;
  readonly name: Say;
  /** 進門 */
  readonly enter: Lines;
  /** 問「你是摳摳吧？」：一句一句來，講到最後一句配件會掉下來 */
  readonly deny: Lines;
}

/** 每家分店都一樣的 */
export const BRANCH = {
  askWho: { 'zh-tw': '你是摳摳吧？', en: 'You’re Koko, aren’t you?', ja: 'あなた、ココでしょ？' },
  askEarly: {
    'zh-tw': '你怎麼比我先到？',
    en: 'How did you get here before me?',
    ja: 'どうして先に着いてるの？',
  },
  early: { 'zh-tw': '我搭早班船。', en: 'I took the early boat.', ja: '朝の便で来たんだ。' },
  askWhy: {
    'zh-tw': '為什麼到處開店？',
    en: 'Why open shops everywhere?',
    ja: 'どうしてあちこちに店を？',
  },
  why: { 'zh-tw': '本店要上市。', en: 'We’re going public.', ja: '当店は上場をめざしてるので。' },
  /** 聊到怪物的恩怨，補一句 */
  cover: {
    'zh-tw': '……以上是我聽別人說的。',
    en: '…Or so I’ve heard. From someone else.',
    ja: '……って、人から聞いた話。',
  },
  talk: { 'zh-tw': '跟店長講話', en: 'Talk to the shopkeeper', ja: '店長と話す' },
} as const satisfies Record<string, Say>;

const BRANCHES: Partial<Record<RideIsland, Branch>> = {
  fuji: {
    look: 'mustache',
    name: { 'zh-tw': '摳大', en: 'Big Ko', ja: 'ココ太' },
    enter: {
      'zh-tw': [
        '歡迎光臨！我們是第一次見面，對吧。（扶了一下鬍子）',
        '本店跟別座島那家沒有關係。招牌一樣是因為……印兩塊比較划算。',
        '拍到怪物的照片都收，哪座島拍的都行。',
      ],
      en: [
        'Welcome! We’ve never met before, right? (adjusts mustache)',
        'No connection to the shop on that other island. The signs match because… two were cheaper to print.',
        'I take any monster photo, from any island.',
      ],
      ja: [
        'いらっしゃい！はじめまして、だよね。（ひげを直す）',
        'よその島の店とは関係ないよ。看板が同じなのは……二枚刷るとお得だったから。',
        'モンスターの写真なら、どの島で撮ったものでも大丈夫。',
      ],
    },
    deny: {
      'zh-tw': [
        '摳摳？不認識。我是他表哥，摳大。',
        '鈴鐺一樣？這是我們家族的……制服。',
        '（假鬍子掉了）你什麼都沒看到。',
      ],
      en: [
        'Koko? Never heard of him. I’m his cousin, Big Ko.',
        'Same bell? That’s our family… uniform.',
        '(the fake mustache falls off) You saw nothing.',
      ],
      ja: [
        'ココ？知らないなあ。私はいとこのココ太。',
        '鈴が同じ？これはうちの一族の……制服。',
        '（つけひげが落ちる）何も見なかったことにして。',
      ],
    },
  },
  cape: {
    look: 'shades',
    name: { 'zh-tw': '摳爾', en: 'Kool', ja: 'クール' },
    enter: {
      'zh-tw': [
        '歡迎光臨。戴墨鏡是因為燈塔太亮。（現在沒有亮）',
        '我看起來很眼熟？大家都這麼說。海邊的猴子都長這樣。',
        '拍到怪物的照片都收，哪座島拍的都行。',
      ],
      en: [
        'Welcome. The shades are for the lighthouse. Very bright. (It isn’t on.)',
        'I look familiar? I get that a lot. All seaside monkeys look like this.',
        'I take any monster photo, from any island.',
      ],
      ja: [
        'いらっしゃい。サングラスは灯台がまぶしいから。（今はついていない）',
        '見覚えがある？よく言われる。海辺の猿はみんなこんな顔だよ。',
        'モンスターの写真なら、どの島で撮ったものでも大丈夫。',
      ],
    },
    deny: {
      'zh-tw': [
        '摳摳？不認識。我是他表弟，摳爾。',
        '鈴鐺一樣？這是我們家族的……制服。',
        '（墨鏡滑下來了）你什麼都沒看到。我也什麼都沒看到，太暗了。',
      ],
      en: [
        'Koko? Never heard of him. I’m his other cousin, Kool.',
        'Same bell? That’s our family… uniform.',
        '(the shades slide off) You saw nothing. Neither did I. It’s dark in these.',
      ],
      ja: [
        'ココ？知らないなあ。私は別のいとこのクール。',
        '鈴が同じ？これはうちの一族の……制服。',
        '（サングラスがずり落ちる）何も見なかったことにして。私も見てない、暗くて。',
      ],
    },
  },
  sunflower: {
    look: 'straw',
    name: { 'zh-tw': '摳籽', en: 'Kernel', ja: 'タネ蔵' },
    enter: {
      'zh-tw': [
        '歡迎光臨！我是在地人，從小種向日葵長大的。（指著一朵蒲公英）',
        '這頂草帽戴很多年了。標籤？標籤是裝飾。',
        '拍到怪物的照片都收，哪座島拍的都行。',
      ],
      en: [
        'Welcome! I’m a local. Grew up growing sunflowers. (points at a dandelion)',
        'I’ve worn this straw hat for years. The price tag? That’s decoration.',
        'I take any monster photo, from any island.',
      ],
      ja: [
        'いらっしゃい！地元の者だよ。ひまわりを育てて大きくなったんだ。（タンポポを指さす）',
        'この麦わら帽子は何年もかぶってる。値札？これは飾り。',
        'モンスターの写真なら、どの島で撮ったものでも大丈夫。',
      ],
    },
    deny: {
      'zh-tw': [
        '摳摳？不認識。我是他鄉下的親戚，摳籽。',
        '鈴鐺一樣？這是我們家族的……制服。',
        '（草帽被風吹走了）你什麼都沒看到。',
      ],
      en: [
        'Koko? Never heard of him. I’m a relative from the countryside. Kernel.',
        'Same bell? That’s our family… uniform.',
        '(the straw hat blows off) You saw nothing.',
      ],
      ja: [
        'ココ？知らないなあ。私は田舎の親戚、タネ蔵。',
        '鈴が同じ？これはうちの一族の……制服。',
        '（麦わら帽子が飛ばされる）何も見なかったことにして。',
      ],
    },
  },
};

/** 這座島的分店；本島是本店，沒有分店 */
export const branchOf = (island: RideIsland): Branch | null =>
  island === HOME_ISLAND ? null : (BRANCHES[island] ?? null);
