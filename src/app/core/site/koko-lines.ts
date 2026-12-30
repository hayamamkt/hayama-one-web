import type { Lang } from '../i18n/langs';

/**
 * 摳摳：碼頭吊飾小舖的老闆，愛錢但不太表現出來，卻開了一家全部免費的店。
 * 台詞三種語言都在這裡。
 * 中文的「摳」是小氣，外文翻不過去，英文、日文就用牠愛錢當笑點。
 */
export type KokoTopic =
  | 'enter' // 進門
  | 'empty' // 沒帶可以換的照片
  | 'trade' // 換到吊飾
  | 'again' // 同一種又來換（全部換過了）
  | 'hang' // 掛上秒數牌
  | 'record' // 破紀錄
  | 'idle' // 放著不理牠
  | 'leave' // 離開
  | 'why' // 為什麼開店
  | 'complete' // 集滿一座島
  | 'bug'; // 帶了蟲的照片來（不能換吊飾）

type Lines = Readonly<Record<Lang, readonly string[]>>;

export const KOKO: Readonly<Record<KokoTopic, Lines>> = {
  enter: {
    'zh-tw': [
      '歡迎光臨！今天全館……（深呼吸）……免費。',
      '隨便看，隨便摸，摸壞了照樣不用賠。我怎麼會訂這種規矩。',
      '你來得正好！剛剛店裡人好多。（店裡只有牠）',
      '本店開幕到現在，業績一直很穩定。別問多穩定。',
    ],
    en: [
      'Welcome! Today everything is… (deep breath) …free.',
      'Look around, touch anything. Break it and you still don’t pay. Who made these rules?',
      'Perfect timing! It was so crowded a minute ago. (Koko is the only one here.)',
      'Business has been steady since opening day. Don’t ask how steady.',
    ],
    ja: [
      'いらっしゃい！本日は全品……（深呼吸）……無料。',
      '見放題、触り放題。壊しても弁償なし。誰だ、こんな決まりを作ったのは。',
      'いいところに来たね！さっきまで満員だったんだよ。（店にはココしかいない）',
      '開店以来、業績はずっと安定してる。どのくらいかは聞かないで。',
    ],
  },
  empty: {
    'zh-tw': [
      '沒照片？沒關係，慢慢看，不急。（櫃檯擦了第三遍）',
      '去外面拍一隻怪物回來，我這裡只收照片。對，只收照片。（看向遠方）',
      '你走過來有叮叮噹噹的聲音。沒事，很好聽而已。',
    ],
    en: [
      'No photo? That’s fine, take your time. No rush. (wipes the counter for the third time)',
      'Go snap a monster and come back. I only take photos. Yes. Only photos. (gazes into the distance)',
      'You jingle a little when you walk. It’s nothing. It’s just a lovely sound.',
    ],
    ja: [
      '写真がない？いいよ、ゆっくり見ていって。急がないから。（カウンターを拭くのは三回目）',
      '外でモンスターを一匹撮っておいで。うちは写真だけ。そう、写真だけ。（遠くを見つめる）',
      '歩いてくるとき、チャリンチャリンって音がした。いや、いい音だなと思っただけ。',
    ],
  },
  trade: {
    'zh-tw': [
      '拍得真好！來，給你一個吊飾。不用找……我是說，不用客氣。',
      '我看看喔……嗯……有點晃。算了，會晃才像真的。成交！',
      '登登！（掏了很久）……等一下，它卡在錢袋裡。',
      '照片還你，吊飾也給你。這種生意到底是誰想出來的？喔，是我。',
    ],
    en: [
      'What a shot! Here’s your charm. Keep the ch… I mean, you’re welcome.',
      'Let me see… hmm… a bit shaky. Well, real things shake. Deal!',
      'Ta-da! (digs around for ages) …Hang on, it’s stuck in my money bag.',
      'You keep the photo and the charm. Who came up with this business? Oh. Me.',
    ],
    ja: [
      'いい写真！はい、チャーム。おつりは……じゃなくて、遠慮はいらないよ。',
      'どれどれ……うーん……ちょっとブレてる。まあ、ブレてるほうが本物っぽい。交渉成立！',
      'じゃじゃーん！（ずっとゴソゴソ）……待って、お金の袋に引っかかってる。',
      '写真は返す、チャームもあげる。こんな商売、誰が考えたんだ？あ、私だ。',
    ],
  },
  again: {
    'zh-tw': [
      '這隻你有了啦！你要第二隻做什麼？……沒有，我純好奇。',
      '一種只能換一個，這是店規。我唯一守得住的店規。',
      '換一隻來嘛，牠都拍到不好意思了。',
    ],
    en: [
      'You already have that one! What would you do with a second? …No reason. Just curious.',
      'One of each per customer. House rule. The only one I’ve managed to keep.',
      'Bring me a different one. That poor thing is getting camera shy.',
    ],
    ja: [
      'その子はもう持ってるでしょ！二つ目は何に使うの？……いや、ただの好奇心。',
      '一種類につき一つ。店の決まり。私が守れている唯一の決まり。',
      '別の子を連れてきてよ。あの子、撮られすぎて照れてるよ。',
    ],
  },
  hang: {
    'zh-tw': [
      '掛好了！這個位置，很多人問過喔。（沒有人問過）',
      '三個字就好，再多就……牌子不夠寬。對，是牌子的關係。',
      '掛歪了比較顯眼，相信專業。',
    ],
    en: [
      'It’s up! Lots of people have asked about this spot. (No one has asked.)',
      'Three characters only. Any more and… the plate’s too small. Yes. It’s the plate.',
      'Crooked gets more attention. Trust a professional.',
    ],
    ja: [
      'かかったよ！この場所、問い合わせが多いんだ。（誰にも聞かれていない）',
      '三文字だけね。それ以上は……札の幅が足りない。そう、札のせい。',
      '曲がってるほうが目立つんだ。プロを信じて。',
    ],
  },
  record: {
    'zh-tw': [
      '這麼快！後面有誰在追你嗎？',
      '舊的秒數我幫你換掉了，舊的我先收著。沒有要幹嘛。',
      '剛剛有一陣風過去，原來是你。我帽子都飛了。我沒有帽子？那飛走的是什麼？',
    ],
    en: [
      'So fast! Is someone chasing you?',
      'I swapped out your old time. I’ll hold on to the old one. No particular reason.',
      'I felt a gust go by. So that was you. It blew my hat off. I don’t own a hat? Then what flew away?',
    ],
    ja: [
      '速い！誰かに追われてるの？',
      '古いタイムは取り替えておいたよ。古いほうは私が預かっておく。別に、何もしないよ。',
      'さっき風が通ったと思ったら、あなたか。帽子が飛んじゃったよ。帽子なんてかぶってない？じゃあ飛んでったのは何？',
    ],
  },
  idle: {
    'zh-tw': [
      '（數空氣）一、二、三……啊，沒事，我在數海浪。',
      '（看了一眼錢袋，又趕快繫好）',
      '你還在嗎？在就好，我沒有怕喔。',
    ],
    en: [
      '(counting thin air) One, two, three… oh, it’s nothing. I’m counting waves.',
      '(peeks into the money bag, then quickly ties it shut)',
      'Still there? Good. I wasn’t scared or anything.',
    ],
    ja: [
      '（空気を数えて）一、二、三……あ、いや、波を数えてただけ。',
      '（お金の袋をちらっとのぞいて、すぐに口を結ぶ）',
      'まだいる？ならいいんだ。怖かったわけじゃないよ。',
    ],
  },
  leave: {
    'zh-tw': [
      '慢走！下次帶朋友來。人多……熱鬧嘛。',
      '要走了喔？我也差不多要忙了。（沒有客人）',
      '記得再來！我都在。船票的事，我們先不談。',
    ],
    en: [
      'Take care! Bring friends next time. A crowd is… lively.',
      'Leaving? I was about to get busy anyway. (There are no other customers.)',
      'Come back soon! I’m always here. Let’s not talk about the boat fare.',
    ],
    ja: [
      '気をつけて！次は友だちも連れてきて。大勢のほうが……にぎやかだし。',
      'もう行くの？私もそろそろ忙しくなるところだったし。（お客さんはいない）',
      'また来てね！いつでもいるよ。船の切符の話は、また今度。',
    ],
  },
  why: {
    'zh-tw': [
      '我是來考察的。考察了三年，還沒考察完。',
      '其實我是老闆的兒子。老闆？老闆也是我。',
      '我搭船要去賺大錢，睡過頭，坐到這裡。',
      '你問這個要……沒有，不用，你問你問。',
    ],
    en: [
      'I’m here on market research. Three years in. Still researching.',
      'Actually, I’m the owner’s son. The owner? Also me.',
      'I was on a boat to go get rich. Overslept. Missed my stop.',
      'That question will be… no, nothing. Go ahead, ask away.',
    ],
    ja: [
      '市場調査に来たんだ。三年たつけど、まだ終わらない。',
      '実は私、店長の息子なんだ。店長？店長も私。',
      '大もうけしに船に乗ったら、寝過ごしてここに着いた。',
      'その質問は……いや、いらない。どうぞどうぞ、聞いて。',
    ],
  },
  complete: {
    'zh-tw': [
      '全部集滿？！我宣布你是本店最重要的客人。（默默闔上帳本）',
      '恭喜！本來想送你一個大獎，可是最大的獎你都拿走了。',
    ],
    en: [
      'The whole set?! I hereby declare you my most important customer. (quietly closes the ledger)',
      'Congratulations! I’d give you a grand prize, but you already took them all.',
    ],
    ja: [
      '全部そろった？！あなたを当店で一番大切なお客さまに認定します。（そっと帳簿を閉じる）',
      'おめでとう！大賞をあげたいけど、一番いいのは全部あなたが持っていった。',
    ],
  },
  bug: {
    'zh-tw': [
      '這個……你自己留著就好。',
      '四隻腳以內都歡迎，六隻以上的先在外面等。',
      '照片拿遠一點，再遠一點。好，很漂亮，收起來。',
    ],
    en: [
      'That one… you can keep it. Really.',
      'Four legs or fewer, come on in. Six or more can wait outside.',
      'Hold the photo a bit farther away. Farther. Good, lovely, now put it away.',
    ],
    ja: [
      'これは……自分で持っていて。本当に。',
      '足が四本までなら歓迎。六本以上は、外で待ってもらって。',
      '写真、もう少し離して。もっと。うん、きれいだね、しまって。',
    ],
  },
};

/** 摳摳跟每隻怪物的恩怨：換到那隻的吊飾時講 */
export const GRUDGES: Readonly<Record<string, Readonly<Record<Lang, string>>>> = {
  slime: {
    'zh-tw': '牠上次來店裡，把地板弄得黏黏的。我沒有在計較，我只是記得日期。',
    en: 'Last time it came in, the floor went all sticky. I’m not holding a grudge. I just remember the date.',
    ja: 'この前うちに来たとき、床をベタベタにしていったんだ。気にしてないよ。日付を覚えてるだけ。',
  },
  mimic: {
    'zh-tw': '……這隻喔。吊飾拿去，拿去。我跟牠有一點財務糾紛。',
    en: '…Oh. That one. Take the charm, just take it. We have a small financial dispute.',
    ja: '……この子か。チャームは持ってって、早く。ちょっとお金のもめごとがあってね。',
  },
  rock: {
    'zh-tw': '我在牠身上坐了一個下午，還跟牠抱怨生意。牠居然都聽進去了。',
    en: 'I sat on it for a whole afternoon, complaining about business. Turns out it was listening.',
    ja: '午後ずっとこの子に座って、商売のグチを言ってたんだ。まさか全部聞いてたとは。',
  },
  treant: {
    'zh-tw': '牠每次都躲在樹後面偷看。想進來就進來嘛，又不會……算了，真的不會。',
    en: 'It’s always peeking from behind a tree. It could just come in. It’s not like I’d… no. I really wouldn’t.',
    ja: 'いつも木の陰からのぞいてる。入ってくればいいのに。別に取ったりは……うん、本当にしない。',
  },
  dragon: {
    'zh-tw': '你敢拍牠？牠每次拿了魚就走。我沒說什麼，我站得很遠。',
    en: 'You dared to photograph that one? It just takes the fish and leaves. I never said a word. I was standing very far away.',
    ja: 'あの子を撮ったの？いつも魚を取って、そのまま帰るんだ。私は何も言ってない。すごく遠くに立ってたから。',
  },
  crab: {
    'zh-tw': '電玩館那個店員，不用吃飯，插電就好。我一直想挖角牠。',
    en: 'The arcade’s employee. No meals, just plug it in. I’ve been trying to hire it away.',
    ja: 'ゲームセンターのあの店員、ごはんいらずで充電だけ。ずっと引き抜きたいと思ってる。',
  },
};

/** 骰子廣場的帳：owe 是丟過骰子的（{n} 是幾顆），none 是一顆都還沒丟 */
export const LEDGER: Readonly<Record<'owe' | 'none', Lines>> = {
  owe: {
    'zh-tw': ['先欠著啦，等我學會怎麼收錢，你就完蛋了。', '你目前欠我 {n} 顆骰子，我都記得喔。'],
    en: [
      'Put it on your tab. Once I learn how to collect, you’re in trouble.',
      'Dice on your tab so far: {n}. I remember every one.',
    ],
    ja: [
      'ツケでいいよ。お金の受け取り方を覚えたら、そのときは覚悟してね。',
      'いまのツケは、サイコロ {n} 個。ぜんぶ覚えてるからね。',
    ],
  },
  none: {
    'zh-tw': ['廣場那箱喔？二手骰子，只許過一次願，九成新。'],
    en: ['The crate at the plaza? Second-hand dice. One wish each, barely used.'],
    ja: ['広場の箱のこと？中古のサイコロだよ。願いごとは一回だけ、ほぼ新品。'],
  },
};
