import type { Lang } from '../i18n/langs';

/**
 * 摳摳：碼頭吊飾小舖的老闆，很愛錢，卻開了一家全部免費的店。
 * 台詞三種語言都在這裡。
 * 中文的「摳」是小氣也是抓癢，外文翻不過去，英文、日文改用抓癢當笑點。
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
  | 'complete'; // 集滿一座島

type Lines = Readonly<Record<Lang, readonly string[]>>;

export const KOKO: Readonly<Record<KokoTopic, Lines>> = {
  enter: {
    'zh-tw': [
      '歡迎光臨！今天全館……免費。唉，我講這兩個字胸口會痛。',
      '隨便看，隨便摸，摸壞了照樣不用賠。我怎麼會訂這種規矩。',
      '你來得正好！剛剛店裡人好多。（店裡只有牠）',
      '本店開幕到現在，營業額一直很穩定。零元，非常穩定。',
    ],
    en: [
      'Welcome! Today everything is… free. Ugh, that word makes my chest itch.',
      'Look around, touch anything. Break it and you still don’t pay. Who made these rules?',
      'Perfect timing! It was so crowded a minute ago. (Koko is the only one here.)',
      'Sales have been steady since opening day. Zero. Very steady.',
    ],
    ja: [
      'いらっしゃい！本日は全品……無料。ああ、この二文字を言うと胸がかゆくなる。',
      '見放題、触り放題。壊しても弁償なし。誰だ、こんな決まりを作ったのは。',
      'いいところに来たね！さっきまで満員だったんだよ。（店にはココしかいない）',
      '開店以来、売り上げはずっと安定してる。ゼロ円。とても安定してる。',
    ],
  },
  empty: {
    'zh-tw': [
      '沒照片？沒關係，看看不用錢。反正買也不用錢。',
      '去外面拍一隻怪物回來，我這裡只收照片，不收現金。講完我自己都想哭。',
      '你口袋裡是不是有零錢的聲音？沒事，我聽聽就好。',
    ],
    en: [
      'No photo? That’s fine, looking is free. So is buying, sadly.',
      'Go snap a monster and come back. I only take photos, no cash. I could cry just saying it.',
      'Is that loose change I hear in your pocket? Never mind. I just like the sound.',
    ],
    ja: [
      '写真がない？いいよ、見るだけならタダ。まあ、買うのもタダだけど。',
      '外でモンスターを一匹撮っておいで。うちは写真だけ、現金お断り。自分で言ってて泣けてくる。',
      'ポケットから小銭の音がしなかった？いや、いいんだ。聞くだけで。',
    ],
  },
  trade: {
    'zh-tw': [
      '拍得真好！這張值一百萬。來，給你一個吊飾，不用找了。',
      '我看看喔……嗯……有點晃。算了，會晃才像真的。成交！',
      '登登！（掏了很久）……等一下，它卡在口袋裡。',
      '照片還你，吊飾也給你。這種生意到底是誰想出來的？喔，是我。',
    ],
    en: [
      'What a shot! This is worth a million. Here’s your charm. Keep the change.',
      'Let me see… hmm… a bit shaky. Well, real things shake. Deal!',
      'Ta-da! (digs around for ages) …Hang on, it’s stuck in my pocket.',
      'You keep the photo and the charm. Who came up with this business? Oh. Me.',
    ],
    ja: [
      'いい写真！百万円の価値がある。はい、チャーム。おつりはいらないよ。',
      'どれどれ……うーん……ちょっとブレてる。まあ、ブレてるほうが本物っぽい。交渉成立！',
      'じゃじゃーん！（ずっとゴソゴソ）……待って、ポケットに引っかかってる。',
      '写真は返す、チャームもあげる。こんな商売、誰が考えたんだ？あ、私だ。',
    ],
  },
  again: {
    'zh-tw': [
      '這隻你有了啦！要湊一對去賣喔？帶我一個。',
      '一種只能換一個，這是店規。我唯一守得住的店規。',
      '換一隻來嘛，牠都拍到不好意思了。',
    ],
    en: [
      'You already have that one! Planning to sell a pair? Count me in.',
      'One of each per customer. House rule. The only one I’ve managed to keep.',
      'Bring me a different one. That poor thing is getting camera shy.',
    ],
    ja: [
      'その子はもう持ってるでしょ！ペアにして売る気？私も混ぜて。',
      '一種類につき一つ。店の決まり。私が守れている唯一の決まり。',
      '別の子を連れてきてよ。あの子、撮られすぎて照れてるよ。',
    ],
  },
  hang: {
    'zh-tw': [
      '掛好了！位置這麼好，照理說要收租金的。',
      '三個字就好，多一個字要加錢。沒有啦，是牌子不夠寬。',
      '掛歪了比較顯眼，相信專業。',
    ],
    en: [
      'It’s up! A spot this good should really come with rent.',
      'Three characters only. A fourth costs extra. Kidding, the plate’s too small.',
      'Crooked gets more attention. Trust a professional.',
    ],
    ja: [
      'かかったよ！こんな一等地、本当なら家賃をもらうところだ。',
      '三文字だけね。四文字目からは追加料金。うそうそ、札の幅が足りないだけ。',
      '曲がってるほうが目立つんだ。プロを信じて。',
    ],
  },
  record: {
    'zh-tw': [
      '這麼快！你是在躲債嗎？',
      '舊的秒數我幫你換掉了，回收不補錢喔。',
      '剛剛有一陣風過去，原來是你。我帽子都飛了。我沒有帽子？那飛走的是什麼？',
    ],
    en: [
      'So fast! Are you running from a debt collector?',
      'I swapped out your old time. No refunds on the used one.',
      'I felt a gust go by. So that was you. It blew my hat off. I don’t own a hat? Then what flew away?',
    ],
    ja: [
      '速い！借金取りから逃げてるの？',
      '古いタイムは取り替えておいたよ。下取り代は出ないからね。',
      'さっき風が通ったと思ったら、あなたか。帽子が飛んじゃったよ。帽子なんてかぶってない？じゃあ飛んでったのは何？',
    ],
  },
  idle: {
    'zh-tw': [
      '（數空氣）一塊、兩塊、三塊……啊，數到哪了？',
      '（抓頭）這裡也沒有錢。',
      '你還在嗎？在就好，我沒有怕喔。',
    ],
    en: [
      '(counting thin air) One coin, two coins, three… ah, where was I?',
      '(scratches head) No money in here either. Just an itch.',
      'Still there? Good. I wasn’t scared or anything.',
    ],
    ja: [
      '（空気を数えて）一枚、二枚、三枚……あれ、どこまで数えたっけ？',
      '（頭をポリポリ）ここにもお金はない。かゆいだけ。',
      'まだいる？ならいいんだ。怖かったわけじゃないよ。',
    ],
  },
  leave: {
    'zh-tw': [
      '慢走！下次帶朋友來，人多我虧得比較快。',
      '要走了喔？我也差不多要忙了。（沒有客人）',
      '記得再來！我會在這裡，因為我沒有錢去別的地方。',
    ],
    en: [
      'Take care! Bring friends next time. I lose money faster in a crowd.',
      'Leaving? I was about to get busy anyway. (There are no other customers.)',
      'Come back soon! I’ll be here. I can’t afford to be anywhere else.',
    ],
    ja: [
      '気をつけて！次は友だちも連れてきて。大勢のほうが早く赤字になるから。',
      'もう行くの？私もそろそろ忙しくなるところだったし。（お客さんはいない）',
      'また来てね！ずっとここにいるよ。よそへ行くお金がないからね。',
    ],
  },
  why: {
    'zh-tw': [
      '我是來考察的。考察了三年，還沒考察完。',
      '其實我是老闆的兒子。老闆？老闆也是我。',
      '我搭船要去賺大錢，睡過頭，坐到這裡。',
      '你問這個要收費喔。……免費啦，煩耶。',
    ],
    en: [
      'I’m here on market research. Three years in. Still researching.',
      'Actually, I’m the owner’s son. The owner? Also me.',
      'I was on a boat to go get rich. Overslept. Missed my stop.',
      'That question costs extra. …Fine, it’s free. So annoying.',
    ],
    ja: [
      '市場調査に来たんだ。三年たつけど、まだ終わらない。',
      '実は私、店長の息子なんだ。店長？店長も私。',
      '大もうけしに船に乗ったら、寝過ごしてここに着いた。',
      'その質問は有料だよ。……無料だよ、もう。',
    ],
  },
  complete: {
    'zh-tw': [
      '全部集滿？！我宣布你是本店最大的客戶，消費總額：零元。',
      '恭喜！本來想送你一個大獎，可是最大的獎你都拿走了。',
    ],
    en: [
      'The whole set?! I hereby declare you my biggest customer. Total spent: zero.',
      'Congratulations! I’d give you a grand prize, but you already took them all.',
    ],
    ja: [
      '全部そろった？！あなたを当店最大のお得意さまに認定します。お買い上げ総額：ゼロ円。',
      'おめでとう！大賞をあげたいけど、一番いいのは全部あなたが持っていった。',
    ],
  },
};

/** 摳摳跟每隻怪物的恩怨：換到那隻的吊飾時講 */
export const GRUDGES: Readonly<Record<string, Readonly<Record<Lang, string>>>> = {
  slime: {
    'zh-tw': '牠上次來店裡，把地板弄得黏黏的，清潔費到現在還沒給。',
    en: 'Last time it came in, the floor went all sticky. Still waiting on that cleaning fee.',
    ja: 'この前うちに来たとき、床をベタベタにしていったんだ。掃除代、まだもらってない。',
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
    'zh-tw': '牠每次都躲在樹後面偷看。看可以，不要學我抓頭。',
    en: 'It’s always peeking from behind a tree. Peek all you like, just stop copying my scratching.',
    ja: 'いつも木の陰からのぞいてる。見るのはいいけど、頭をかくマネはやめて。',
  },
  dragon: {
    'zh-tw': '你敢拍牠？牠抓魚從來不付錢，我也不敢跟牠要。',
    en: 'You dared to photograph that one? It never pays for its fish, and I’m not going to ask.',
    ja: 'あの子を撮ったの？魚代を払ったことは一度もないけど、請求する勇気もない。',
  },
  crab: {
    'zh-tw': '電玩館那個店員，不用吃飯，插電就好。我一直想挖角牠。',
    en: 'The arcade’s employee. No meals, just plug it in. I’ve been trying to hire it away.',
    ja: 'ゲームセンターのあの店員、ごはんいらずで充電だけ。ずっと引き抜きたいと思ってる。',
  },
};
