import type { Lang } from '../i18n/langs';
import { type Blank, BLANKS, type Deed } from './mailbox';

/**
 * 部屋信箱裡的信，三種語言都在這裡。
 *
 * - LETTERS：怪物寫給島主的，每三天換一封，當天每個人看到的都一樣（順序跟 mailbox.ts 的 POSTED 一樣，新的往後加）
 * - DEED_LETTERS：訪客在島上做了什麼，隔天收到的信，只有那位訪客看得到
 * - WET_REPLY：訪客寄信給島主之後，噗溜回的
 *
 * 波浪號包起來的字（~像這樣~）泡過水，畫面上會糊掉。
 * id 會存進瀏覽器，取了就不能改。塔的門、小舖的彩蛋、史萊姆大量發生的時間都不要寫進信裡。
 */
export type Sender = 'slime' | 'king' | 'rock' | 'treant' | 'mimic' | 'dragon' | 'crab' | 'koko';

export type Text = Readonly<Record<Lang, string>>;

export interface Letter {
  readonly id: string;
  readonly from: Sender;
  readonly body: Text;
  /** 整張濕掉的信 */
  readonly wet?: boolean;
}

export const LETTERS: readonly Letter[] = [
  {
    id: 'rock-1',
    from: 'rock',
    body: {
      'zh-tw':
        '島主：\n海邊那顆石頭不是我，旁邊那顆也不是。\n另外想請教，有沒有人發現海邊的石頭有時候少一顆，有時候多一顆？\n我只是問問。',
      en: 'Dear Island Keeper,\nThat rock on the beach isn’t me. Neither is the one next to it.\nAlso, has anyone noticed that the beach is sometimes one rock short, and sometimes one rock over?\nJust asking.',
      ja: '島主さまへ\n浜辺のあの石は私ではありません。となりの石も違います。\nところで、浜辺の石がときどき一つ減ったり、一つ増えたりしているのに、気づいた人はいますか？\n聞いてみただけです。',
    },
  },
  {
    id: 'mimic-1',
    from: 'mimic',
    body: {
      'zh-tw':
        '島主：\n有人在問山洞裡的箱子是不是普通的箱子。\n是的，百分之九十九是。歡迎打開。\n手可以伸進來一點。再進來一點。',
      en: 'Dear Island Keeper,\nPeople keep asking whether the chest in the cave is an ordinary chest.\nYes. Ninety-nine percent. Please do open it.\nPut your hand in a little further. A little further.',
      ja: '島主さまへ\n洞くつの箱はふつうの箱なのか、とよく聞かれます。\nはい、九十九パーセントふつうです。どうぞ開けてください。\n手をもう少し奥へ。もう少し奥へ。',
    },
  },
  {
    id: 'treant-1',
    from: 'treant',
    body: {
      'zh-tw': '島主：\n我聽到你說要「剪樹」，三天沒睡。\n大樹說你講的是「剪輯」。\n剪輯會痛嗎？',
      en: 'Dear Island Keeper,\nI heard you say you were going to “cut the trees”. I haven’t slept in three days.\nThe big tree says it was “count the trees”.\nI said “here” anyway, just in case.',
      ja: '島主さまへ\n「木を切る」と聞こえて、三日も眠れませんでした。\n大きな木が言うには、「気を配る」だったそうです。\n木を配るのも、やめてほしいです。',
    },
  },
  {
    id: 'dragon-1',
    from: 'dragon',
    body: {
      'zh-tw':
        '島主：\n今日漁獲報告：大魚一條，比我的尾巴還長。\n沒有照片，因為牠跑了。\n請照樣登記。',
      en: 'Dear Island Keeper,\nToday’s catch: one big fish, longer than my tail.\nThere is no photo, because it got away.\nPlease record it anyway.',
      ja: '島主さまへ\n本日の漁獲報告。大きな魚、一匹。私のしっぽより長い。\n写真はありません。逃げたからです。\nそのまま記録しておいてください。',
    },
  },
  {
    id: 'koko-1',
    from: 'koko',
    body: {
      'zh-tw':
        '島主：\n關於小舖的租金，我們說好不提。\n我寫這封信只是要讓你知道，我沒有提。\n今天也沒有提。',
      en: 'Dear Island Keeper,\nAbout the rent for the shop: we agreed not to bring it up.\nI’m writing only to let you know that I haven’t brought it up.\nNot today, either.',
      ja: '島主さまへ\n店の家賃のことは、言わない約束でしたね。\nこの手紙は、私が言っていないことをお知らせするためのものです。\n今日も言っていません。',
    },
  },
  {
    id: 'king-1',
    from: 'king',
    body: {
      'zh-tw':
        '島主：\n朕今日巡島一圈。花圃甚好，海風甚好，石板路有點燙肚子。\n命你明日之前，把太陽調小。',
      en: 'Island Keeper,\nWe toured the island today. The flower beds are fine. The sea breeze is fine. The cobblestones are hot on Our belly.\nYou have until tomorrow to turn the sun down.',
      ja: '島主よ\n朕は本日、島をひとまわりした。花壇よし、潮風よし、石畳は腹が熱い。\n明日までに太陽を弱めておくように。',
    },
  },
  {
    id: 'crab-1',
    from: 'crab',
    body: {
      'zh-tw': '島主你好，我是 1P。\n請問 2P 什麼時候來？\n我開始鈕已經按好了，手放在這裡等。',
      en: 'Hello, Island Keeper. This is 1P.\nWhen is 2P coming?\nI’ve already pressed START. I’m keeping my claw on the button.',
      ja: '島主さん、こんにちは。1P です。\n2P はいつ来ますか？\nスタートボタンはもう押しました。ハサミを置いたまま待っています。',
    },
  },
  {
    id: 'slime-1',
    from: 'slime',
    body: {
      'zh-tw': '噗溜。\n噗溜噗溜，噗溜。\n（信紙正中間有一個圓圓的印子，看起來是坐著寫的）\n噗。',
      en: 'Puliu.\nPuliu puliu, puliu.\n(There is a round mark in the middle of the page. It seems the writer was sitting on it.)\nPu.',
      ja: 'プリウ。\nプリウプリウ、プリウ。\n（紙の真ん中に丸いあとがある。座ったまま書いたらしい）\nプ。',
    },
  },
  {
    id: 'rock-2',
    from: 'rock',
    body: {
      'zh-tw':
        '島主：\n昨天有人對我舉起相機，我站著不動，站了四十分鐘。\n後來才知道，他拍的是我後面的海。\n腳還是麻的。如果石頭有腳的話。',
      en: 'Dear Island Keeper,\nYesterday someone raised a camera at me, so I stood still for forty minutes.\nIt turns out they were photographing the sea behind me.\nMy feet are still numb. If rocks had feet, that is.',
      ja: '島主さまへ\n昨日、カメラを向けられたので、四十分じっとしていました。\n撮っていたのは、後ろの海だったそうです。\nまだ足がしびれています。もし石に足があれば、の話ですが。',
    },
  },
  {
    id: 'mimic-2',
    from: 'mimic',
    body: {
      'zh-tw':
        '島主：\n您家門口好像缺一個放鞋子的箱子，我想應徵。\n專長是打開和關上。\n鞋子通常會還。',
      en: 'Dear Island Keeper,\nYour front door seems to be missing a shoe box. I would like to apply.\nMy skills are opening and closing.\nShoes are usually returned.',
      ja: '島主さまへ\nお宅の玄関には、靴を入れる箱が足りないようです。応募します。\n特技は、開くことと閉じることです。\n靴は、たいていお返しします。',
    },
  },
  {
    id: 'treant-2',
    from: 'treant',
    body: {
      'zh-tw':
        '島主：\n聽說大家要來島上「露營」，我把葉子都洗好了。\n結果大家拿著相機。\n大樹說是「錄影」。葉子白洗了，請多錄一點。',
      en: 'Dear Island Keeper,\nI heard everyone was bringing a “campfire”, so I hid for two days.\nThe big tree says it was a “camera”.\nPlease tell them to speak up. I’m made of wood.',
      ja: '島主さまへ\nみんなが「たき火」を持ってくると聞いて、二日隠れていました。\n大きな木が言うには、「たのしい」だったそうです。\nはっきり話すように伝えてください。私は木でできています。',
    },
  },
  {
    id: 'dragon-2',
    from: 'dragon',
    body: {
      'zh-tw':
        '島主：\n聽說有人講我站在塔頂的樣子很像皇帝。\n請轉告他再說一次。上面風大，我只聽到後半句。',
      en: 'Dear Island Keeper,\nI hear someone said I look like an emperor up on the tower.\nPlease ask them to say it again. It’s windy up there, and I only caught the second half.',
      ja: '島主さまへ\n塔の上の私が皇帝のようだと、だれかが言ったそうですね。\nもう一度言うように伝えてください。上は風が強くて、後半しか聞こえませんでした。',
    },
  },
  {
    id: 'crab-2',
    from: 'crab',
    body: {
      'zh-tw':
        '島主：\n今天巡電玩館門口，撿到一顆螺絲，本來要交給你。\n後來發現是我的。\n現在走路會一直往左邊轉，請大家不要以為我在表演。',
      en: 'Dear Island Keeper,\nOn patrol outside the arcade today I found a screw, and I was going to turn it in.\nThen I realized it was mine.\nI keep drifting left when I walk now. Please tell everyone it’s not a performance.',
      ja: '島主さんへ\n今日、ゲームセンターの前でネジを一本拾いました。届けるつもりでした。\nよく見たら、私のでした。\n歩くとずっと左に曲がります。芸だと思わないでください。',
    },
  },
  {
    id: 'king-2',
    from: 'king',
    body: {
      'zh-tw':
        '島主：\n朕的噗溜們說，島上的草很好躺。准。\n另外，是誰一直戳牠們？\n不用回答，朕有名單。',
      en: 'Island Keeper,\nOur Puliu report that the grass here is good for lying on. Granted.\nOne more thing: who keeps poking them?\nNo need to answer. We have a list.',
      ja: '島主よ\n朕のプリウたちが、島の草は寝心地がよいと申しておる。許す。\nところで、あの者たちをつつき続けているのはだれだ？\n答えずともよい。名簿がある。',
    },
  },
  {
    id: 'rock-3',
    from: 'rock',
    body: {
      'zh-tw':
        '島主：\n想申請換位置。現在這裡每天都有海浪。\n我不是怕水，是浪每次都突然來。\n如果不方便，請當我沒寫。\n我已經後悔寄出了。',
      en: 'Dear Island Keeper,\nI’d like to request a different spot. This one gets waves every day.\nI’m not afraid of water. It’s just that waves never say they’re coming.\nIf it’s any trouble, please forget I wrote.\nI already regret mailing this.',
      ja: '島主さまへ\n場所を替えてほしいです。ここは毎日、波が来ます。\n水が怖いのではありません。波がいつも急に来るのです。\nご迷惑なら、なかったことにしてください。\n出したことを、もう後悔しています。',
    },
  },
  {
    id: 'koko-2',
    from: 'koko',
    body: {
      'zh-tw':
        '島主：\n今天店裡來了好多客人，我數了三遍。\n三遍都是同一位。\n他很有禮貌，我幫他留了位子。',
      en: 'Dear Island Keeper,\nSo many customers came by today. I counted them three times.\nIt was the same one all three times.\nVery polite. I’m saving a spot for them.',
      ja: '島主さまへ\n今日はお客さんがたくさん来たので、三回数えました。\n三回とも同じ人でした。\n礼儀正しい人だったので、席を取ってあります。',
    },
  },
  {
    id: 'mimic-3',
    from: 'mimic',
    body: {
      'zh-tw':
        '島主：\n本月統計：七個人打開我。\n六個人尖叫，一個人說「果然」。\n我比較喜歡前面六個。',
      en: 'Dear Island Keeper,\nThis month’s numbers: seven people opened me.\nSix screamed. One said, “Knew it.”\nI prefer the first six.',
      ja: '島主さまへ\n今月の統計。私を開けた人、七人。\n六人は悲鳴、一人は「やっぱり」。\n私は最初の六人のほうが好きです。',
    },
  },
  {
    id: 'dragon-3',
    from: 'dragon',
    body: {
      'zh-tw':
        '島主：\n昨晚夢到一條很大的魚，這次沒有跑掉。\n醒來嘴裡是樹枝，窩少了一個角。\n請派人來修。不用問原因。',
      en: 'Dear Island Keeper,\nLast night I dreamed of an enormous fish, and this time it didn’t get away.\nI woke up with a mouthful of twigs. The nest is missing a corner.\nPlease send someone to fix it. No questions.',
      ja: '島主さまへ\nゆうべ、とても大きな魚の夢を見ました。今度は逃げませんでした。\n目が覚めたら口の中は枝で、巣の角が一つなくなっていました。\n修理の人をお願いします。理由は聞かないでください。',
    },
  },
  {
    id: 'treant-3',
    from: 'treant',
    body: {
      'zh-tw': '島主：\n有人說木耳煮湯很好喝。\n這次我沒有聽錯，我問了三遍。\n請你解釋。',
      en: 'Dear Island Keeper,\nSomeone said Wood Ear is delicious in soup.\nI didn’t mishear it this time. I asked three times.\nPlease explain.',
      ja: '島主さまへ\nキクラゲはスープに入れるとおいしい、とだれかが言いました。\n今度は聞き間違いではありません。三回聞き直しました。\n説明してください。',
    },
  },
  {
    id: 'crab-3',
    from: 'crab',
    body: {
      'zh-tw':
        '島主：\n昨晚充電充到 100%，今天多繞了兩圈，沒有人看到。\n沒有人看到的圈數，可以算進最高分嗎？\n我先幫自己加上去了。',
      en: 'Dear Island Keeper,\nI charged all the way to 100% last night and ran two extra laps today. Nobody saw.\nDo laps nobody saw count toward the high score?\nI’ve gone ahead and added them.',
      ja: '島主さんへ\nゆうべ 100% まで充電できたので、今日は二周多く回りました。だれも見ていませんでした。\nだれも見ていない周回は、ハイスコアに入りますか？\nとりあえず足しておきました。',
    },
  },
];

/** 訪客在島上做了什麼，隔天收到的信 */
export const DEED_LETTERS: Readonly<Record<Deed, Letter>> = {
  rock: {
    id: 'deed-rock',
    from: 'rock',
    body: {
      'zh-tw':
        '拍我的那位：\n我要抗議。我走到一半，你就按了快門。\n現在全島都知道石頭會走路了。\n那張照片請寫上「光線問題」。\n（簽名的時候手在抖）',
      en: 'To the one who photographed me:\nI wish to protest. I was mid-step when you pressed the shutter.\nNow the whole island knows rocks can walk.\nPlease label that photo “trick of the light”.\n(My hand shook when I signed this.)',
      ja: '私を撮った方へ\n抗議します。歩いている途中でシャッターを切りましたね。\n石が歩くことが、島じゅうに知られてしまいました。\nあの写真には「光のせい」と書いておいてください。\n（サインする手がふるえています）',
    },
  },
  treant: {
    id: 'deed-treant',
    from: 'treant',
    body: {
      'zh-tw':
        '拍我的那位：\n那天你按快門的時候，說了一句「好帥」，對吧？\n大樹說你講的是「好曬」。\n我決定相信我自己的耳朵。',
      en: 'To the one who photographed me:\nWhen you took my picture you said, “How handsome,” right?\nThe big tree says it was “My hand’s numb.”\nI’ve decided to trust my own ears.',
      ja: '私を撮った方へ\nあの日、シャッターを切りながら「かわいい」と言いましたよね？\n大きな木は「こわい」だったと言います。\n私は自分の耳を信じることにしました。',
    },
  },
  mimic: {
    id: 'deed-mimic',
    from: 'mimic',
    body: {
      'zh-tw':
        '拍我的那位：\n謝謝你來看我，不過你站得有點遠。\n蓋子裡面比較暗，要靠近才看得清楚。\n帶朋友來也可以，裝得下。',
      en: 'To the one who photographed me:\nThank you for visiting. You stood rather far away, though.\nIt’s dark under the lid. You have to come close to see.\nBring a friend. There’s room.',
      ja: '私を撮った方へ\n会いに来てくれてありがとう。でも、少し遠かったですね。\nふたの中は暗いので、近づかないとよく見えません。\nお友達も連れてきてください。入ります。',
    },
  },
  lost: {
    id: 'deed-lost',
    from: 'dragon',
    body: {
      'zh-tw':
        '拍我的那位：\n關於魚跑掉的那張照片，我可以解釋。\n是我放牠走的，牠還小。\n（照片裡看起來比我大，是角度問題）\n請貼在照片書的最後一頁。',
      en: 'To the one who photographed me:\nAbout the photo where the fish gets away: I can explain.\nI let it go. It was only a little one.\n(It looks bigger than me in the photo. That’s the angle.)\nPlease put it on the last page of your photo book.',
      ja: '私を撮った方へ\n魚が逃げていくあの写真について、説明させてください。\n逃がしてやったのです。まだ小さかったので。\n（写真で私より大きく見えるのは、角度のせいです）\nフォトブックの最後のページに貼ってください。',
    },
  },
  flight: {
    id: 'deed-flight',
    from: 'dragon',
    body: {
      'zh-tw':
        '跟我飛過的客人：\n感謝搭乘。本航班沒有安全帶，也沒有目的地。\n途中如果有東西掉進海裡，就是魚的了。\n期待再次為您服務。服務是指飛，不是載。',
      en: 'To the guest who flew with me:\nThank you for flying with us. This flight has no seat belts and no destination.\nAnything dropped into the sea now belongs to the fish.\nWe look forward to serving you again. By serving, I mean flying. Not carrying.',
      ja: '一緒に飛んだお客さまへ\nご搭乗ありがとうございました。当便にはシートベルトも目的地もありません。\n途中で海に落ちた物は、魚のものになります。\nまたのご利用をお待ちしております。飛ぶだけです。荷物は運びません。',
    },
  },
  crab: {
    id: 'deed-crab',
    from: 'crab',
    body: {
      'zh-tw':
        '你好，2P！\n等你好久了。那天你一坐上來，我差點忘記自己要去哪裡。\n分數我記好了：你一分，我也一分。\n下次換你投幣。',
      en: 'Hello, 2P!\nI’ve been waiting for ages. When you climbed on, I almost forgot where I was going.\nI kept score: one point for you, one for me.\nNext time, you insert the coin.',
      ja: '2P さん、こんにちは！\nずっと待っていました。乗ってくれたとき、どこへ行くのか忘れそうになりました。\n点数はつけておきました。あなたが 1 点、私も 1 点。\n次はあなたがコインを入れる番です。',
    },
  },
  king: {
    id: 'deed-king',
    from: 'king',
    body: {
      'zh-tw':
        '拍朕的那位：\n照片朕看過了。朕沒有太大，是你的相機太小。\n朕的左臉比較圓，下次拍那邊。\n圓的那邊就是左邊。',
      en: 'To the one who photographed Us:\nWe have seen the picture. We are not too big. Your camera is too small.\nOur left side is the rounder one. Shoot that side next time.\nWhichever side is round is the left.',
      ja: '朕を撮った者へ\n写真は見た。朕が大きいのではない。そなたのカメラが小さいのだ。\n朕は左側のほうが丸い。次はそちらから撮るように。\n丸いほうが左である。',
    },
  },
  charm: {
    id: 'deed-charm',
    from: 'koko',
    body: {
      'zh-tw':
        '收據\n品名：吊飾一個\n收您：照片一張（已歸還）\n金額：這格印壞了\n歡迎再來，用看的也可以。',
      en: 'RECEIPT\nItem: one charm\nReceived: one photo (returned)\nAmount: this box didn’t print\nPlease come again. Just looking is fine, too.',
      ja: '領収書\n品名：チャーム 一個\nお預かり：写真 一枚（返却済み）\n金額：この欄は印刷ミス\nまたどうぞ。見るだけでもいいですよ。',
    },
  },
};

export const WET_REPLY: Letter = {
  id: 'reply',
  from: 'slime',
  wet: true,
  body: {
    'zh-tw':
      '噗溜！\n你的信我好好抱著，~一路上都~沒有掉。\n經過噴水池的時候~我只有進去一下下~。\n已經交給島主了。你的信沒有濕，\n濕的是~我這一封~。',
    en: 'Puliu!\nI hugged your letter tight ~the whole way~ and never dropped it.\nWhen we passed the fountain ~I only went in for a second~.\nThe Island Keeper has it now. Your letter stayed dry.\nThe wet one is ~this one here~.',
    ja: 'プリウ！\nあなたの手紙は、しっかり抱えて~ずっと~落としませんでした。\n噴水の前を通ったとき、~ほんのちょっとだけ入りました~。\nもう島主さんに渡しました。あなたの手紙はぬれていません。\nぬれたのは~この手紙~です。',
  },
};

// ---------------------------------------------------------------- 訪客寫給島主的定型文

/** 三段拼成一句。資料庫只存第幾個，所以只能往後面加、不能換順序也不能刪（規則最多收到第 31 個） */
export const PHRASES: Readonly<Record<Blank, readonly Text[]>> = {
  where: [
    { 'zh-tw': '碼頭', en: 'at the pier', ja: '桟橋' },
    { 'zh-tw': '骰子廣場', en: 'at the Dice Plaza', ja: 'サイコロ広場' },
    { 'zh-tw': '向日葵田', en: 'in the sunflower field', ja: 'ひまわり畑' },
    { 'zh-tw': '海邊的路上', en: 'on the seaside road', ja: '海辺の道' },
    { 'zh-tw': '高山下面', en: 'at the foot of the mountain', ja: '山のふもと' },
    { 'zh-tw': '山洞門口', en: 'outside the cave', ja: '洞くつの入り口' },
    { 'zh-tw': '電玩館前面', en: 'in front of the arcade', ja: 'ゲームセンターの前' },
    { 'zh-tw': '作品陳列館', en: 'at the museum', ja: '作品展示館' },
  ],
  saw: [
    { 'zh-tw': '一群噗溜', en: 'a bunch of Puliu', ja: 'プリウの群れ' },
    { 'zh-tw': '會走路的石頭', en: 'a rock that walks', ja: '歩く石' },
    {
      'zh-tw': '躲在樹後面的小樹精',
      en: 'a little treant hiding',
      ja: '木の後ろに隠れた小さなトレント',
    },
    { 'zh-tw': '在抓魚的龍', en: 'a dragon fishing', ja: '魚をとる竜' },
    { 'zh-tw': '會咬人的寶箱', en: 'a chest that bites', ja: 'かみつく宝箱' },
    { 'zh-tw': '一直繞圈的小螃蟹', en: 'a crab doing laps', ja: 'ぐるぐる回るカニ' },
    { 'zh-tw': '開店的猴子', en: 'a monkey running a shop', ja: '店を開いているサル' },
    { 'zh-tw': '很漂亮的夕陽', en: 'a beautiful sunset', ja: 'きれいな夕日' },
  ],
  felt: [
    { 'zh-tw': '很開心', en: 'it made me happy', ja: 'うれしかったです' },
    { 'zh-tw': '有點嚇到', en: 'it startled me a little', ja: 'ちょっとびっくりしました' },
    { 'zh-tw': '想再來一次', en: 'I want to come back', ja: 'また来たいと思いました' },
    {
      'zh-tw': '應該多拍一張',
      en: 'I should have taken one more photo',
      ja: 'もう一枚撮ればよかったです',
    },
    { 'zh-tw': '肚子餓了', en: 'it made me hungry', ja: 'おなかがすきました' },
    { 'zh-tw': '好想搬來住', en: 'I want to move here', ja: 'ここに住みたくなりました' },
    {
      'zh-tw': '牠好像也在看我',
      en: 'I think it was watching me, too',
      ja: '向こうも私を見ていた気がします',
    },
    { 'zh-tw': '今天沒有白來', en: 'today was worth the trip', ja: '今日は来てよかったです' },
  ],
};

/** 三個空格前面的字 */
export const FRAME: Readonly<Record<Lang, readonly [string, string, string]>> = {
  'zh-tw': ['我在', '看到', '覺得'],
  en: ['I was', 'I saw', 'and'],
  ja: ['', 'で', 'を見て'],
};

/** 號碼拼回一句中文，給島主看；認不得的號碼（以後加的、亂寄的）是問號 */
export function sentenceOf(note: Readonly<Record<Blank, number>>): string {
  const [where, saw, felt] = BLANKS.map((b) => PHRASES[b][note[b]]?.['zh-tw'] ?? '？');
  return `我在${where}看到${saw}，覺得${felt}。`;
}

const ALL: ReadonlyMap<string, Letter> = new Map(
  [...LETTERS, ...Object.values(DEED_LETTERS), WET_REPLY].map((l) => [l.id, l]),
);
/** 信箱裡的 id（mailbox.ts）→ 那封信 */
export const letterById = (id: string): Letter => ALL.get(id)!;
