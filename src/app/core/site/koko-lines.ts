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
  | 'bug' // 帶了蟲的照片來（不能換吊飾）
  | 'locked' // 點了還沒揭曉的「？」卡片
  | 'morning' // 早上來（照訪客的時鐘，見 koko.ts 的 clockTopic）
  | 'noon' // 下午來
  | 'evening' // 傍晚、晚上來
  | 'late' // 深夜來
  | 'owe' // 骰子廣場的帳：丟過骰子的，先客套
  | 'count' // 再報數字（{n} 是幾顆）
  | 'none' // 一顆都還沒丟
  | 'hole' // 站在小舖旁邊的洞口問「這是什麼？」
  | 'offer' // 問要不要辦島民證（只問一次）
  | 'pass' // 先不辦
  | 'issued'; // 證件辦好了

type Lines = Readonly<Record<Lang, readonly string[]>>;

export const KOKO: Readonly<Record<KokoTopic, Lines>> = {
  enter: {
    'zh-tw': [
      '歡迎光臨！今天全館……（深呼吸）……免費。',
      '隨便看，隨便摸，摸壞了照樣不用賠。我怎麼會訂這種規矩。',
      '你來得正好！剛剛店裡人好多。（店裡只有牠）',
      '本店開幕到現在，業績一直很穩定。別問多穩定。',
      '又是你！我就說鈴鐺今天怎麼特別響。',
      '歡迎歡迎，櫃檯我剛擦亮。你看，照得到你的臉，也照得到你的口袋。',
      '來得真巧，本店正好在營業。本店每次都正好在營業。',
    ],
    en: [
      'Welcome! Today everything is… (deep breath) …free.',
      'Look around, touch anything. Break it and you still don’t pay. Who made these rules?',
      'Perfect timing! It was so crowded a minute ago. (Koko is the only one here.)',
      'Business has been steady since opening day. Don’t ask how steady.',
      'You again! I knew my bell sounded extra loud today.',
      'Come in, come in. I just polished the counter. Look, you can see your face in it. And your pockets.',
      'What luck, we happen to be open. We always happen to be open.',
    ],
    ja: [
      'いらっしゃい！本日は全品……（深呼吸）……無料。',
      '見放題、触り放題。壊しても弁償なし。誰だ、こんな決まりを作ったのは。',
      'いいところに来たね！さっきまで満員だったんだよ。（店にはココしかいない）',
      '開店以来、業績はずっと安定してる。どのくらいかは聞かないで。',
      'またあなた！どうりで今日は鈴がよく鳴ると思った。',
      'どうぞどうぞ、カウンターを磨いたばかりなんだ。ほら、あなたの顔が映る。ポケットも映る。',
      'ちょうどよかった、いま営業中だよ。いつ来ても、ちょうど営業中。',
    ],
  },
  empty: {
    'zh-tw': [
      '沒照片？沒關係，慢慢看，不急。（櫃檯擦了第三遍）',
      '去外面拍一隻怪物回來，我這裡只收照片。對，只收照片。（看向遠方）',
      '你走過來有叮叮噹噹的聲音。沒事，很好聽而已。',
      '沒帶照片也可以進來吹風，風不算在內。……真的不算。',
      '相機帶了嗎？那你怎麼還站在這裡。不是趕你，是替你著急。',
    ],
    en: [
      'No photo? That’s fine, take your time. No rush. (wipes the counter for the third time)',
      'Go snap a monster and come back. I only take photos. Yes. Only photos. (gazes into the distance)',
      'You jingle a little when you walk. It’s nothing. It’s just a lovely sound.',
      'No photo? You can still come in for the breeze. The breeze isn’t included. …Really, it isn’t.',
      'Got your camera? Then why are you still standing here? I’m not shooing you out. I’m worried for you.',
    ],
    ja: [
      '写真がない？いいよ、ゆっくり見ていって。急がないから。（カウンターを拭くのは三回目）',
      '外でモンスターを一匹撮っておいで。うちは写真だけ。そう、写真だけ。（遠くを見つめる）',
      '歩いてくるとき、チャリンチャリンって音がした。いや、いい音だなと思っただけ。',
      '写真がなくても、風に当たりにおいで。風は数に入れないから。……本当に入れない。',
      'カメラは持った？じゃあ、どうしてまだここにいるの。追い出してるんじゃないよ、代わりに焦ってるだけ。',
    ],
  },
  trade: {
    'zh-tw': [
      '拍得真好！來，給你一個吊飾。不用找……我是說，不用客氣。',
      '我看看喔……嗯……有點晃。算了，會晃才像真的。成交！',
      '登登！（掏了很久）……等一下，它卡在錢袋裡。',
      '照片還你，吊飾也給你。這種生意到底是誰想出來的？喔，是我。',
      '這張好，這張我喜歡。手伸出來。……另一隻手也可以。',
      '我算一下喔……沒錯，剛剛好。（又算了一次）',
      '拿好，別掉到海裡。上次掉下去那個，我撈了一個下午。',
    ],
    en: [
      'What a shot! Here’s your charm. Keep the ch… I mean, you’re welcome.',
      'Let me see… hmm… a bit shaky. Well, real things shake. Deal!',
      'Ta-da! (digs around for ages) …Hang on, it’s stuck in my money bag.',
      'You keep the photo and the charm. Who came up with this business? Oh. Me.',
      'Good one. I like this one. Hold out your hand. …The other one works too.',
      'Let me work this out… yes, exactly right. (works it out again)',
      'Hold tight, don’t drop it in the sea. I spent a whole afternoon fishing out the last one.',
    ],
    ja: [
      'いい写真！はい、チャーム。おつりは……じゃなくて、遠慮はいらないよ。',
      'どれどれ……うーん……ちょっとブレてる。まあ、ブレてるほうが本物っぽい。交渉成立！',
      'じゃじゃーん！（ずっとゴソゴソ）……待って、お金の袋に引っかかってる。',
      '写真は返す、チャームもあげる。こんな商売、誰が考えたんだ？あ、私だ。',
      'これはいい、気に入った。手を出して。……反対の手でもいいよ。',
      '計算するね……うん、ぴったり。（もう一回計算する）',
      'しっかり持って、海に落とさないで。この前落ちたやつは、午後いっぱいかけてすくったんだ。',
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
      '好了，風吹不掉。我打了三個結，第三個我自己也解不開。',
      '掛在這裡，騎過去的人都看得到。騎太快的就沒辦法了，你知道的，像你。',
    ],
    en: [
      'It’s up! Lots of people have asked about this spot. (No one has asked.)',
      'Three characters only. Any more and… the plate’s too small. Yes. It’s the plate.',
      'Crooked gets more attention. Trust a professional.',
      'Done. The wind won’t get it. I tied three knots, and I can’t undo the third one myself.',
      'Up here, everyone riding by can see it. Except the ones going too fast. You know. Like you.',
    ],
    ja: [
      'かかったよ！この場所、問い合わせが多いんだ。（誰にも聞かれていない）',
      '三文字だけね。それ以上は……札の幅が足りない。そう、札のせい。',
      '曲がってるほうが目立つんだ。プロを信じて。',
      'できた、風でも飛ばないよ。三回結んだ。三つ目は私にもほどけない。',
      'ここなら通る人みんなに見える。速すぎる人には見えないけどね。ほら、あなたみたいな。',
    ],
  },
  record: {
    'zh-tw': [
      '這麼快！後面有誰在追你嗎？',
      '舊的秒數我幫你換掉了，舊的我先收著。沒有要幹嘛。',
      '剛剛有一陣風過去，原來是你。我帽子都飛了。我沒有帽子？那飛走的是什麼？',
      '破紀錄了！要不要敲鐘慶祝？我沒有鐘，我有鈴鐺。（叮）',
      '坐一下，你的輪子還在冒煙。椅子在廣場，不在我這裡。',
    ],
    en: [
      'So fast! Is someone chasing you?',
      'I swapped out your old time. I’ll hold on to the old one. No particular reason.',
      'I felt a gust go by. So that was you. It blew my hat off. I don’t own a hat? Then what flew away?',
      'A new record! Shall we ring the gong? I don’t have a gong. I have a bell. (ding)',
      'Have a seat, your wheels are still smoking. The benches are at the plaza, though. Not here.',
    ],
    ja: [
      '速い！誰かに追われてるの？',
      '古いタイムは取り替えておいたよ。古いほうは私が預かっておく。別に、何もしないよ。',
      'さっき風が通ったと思ったら、あなたか。帽子が飛んじゃったよ。帽子なんてかぶってない？じゃあ飛んでったのは何？',
      '新記録！鐘を鳴らしてお祝いする？鐘はないけど、鈴ならある。（チリン）',
      'ちょっと座りなよ、タイヤからまだ煙が出てる。ベンチは広場だけどね。ここにはない。',
    ],
  },
  idle: {
    'zh-tw': [
      '（數空氣）一、二、三……啊，沒事，我在數海浪。',
      '（看了一眼錢袋，又趕快繫好）',
      '你還在嗎？在就好，我沒有怕喔。',
      '（把吊飾排整齊，退後一步，又排了一次）',
      '今天的衣服好看嗎？一天一件，輪著穿。省……省得想。',
      '（假裝在看海，其實在看你的口袋）',
      '剛剛那聲叮噹是我的鈴鐺，不是有東西掉了。我檢查過了，兩次。',
    ],
    en: [
      '(counting thin air) One, two, three… oh, it’s nothing. I’m counting waves.',
      '(peeks into the money bag, then quickly ties it shut)',
      'Still there? Good. I wasn’t scared or anything.',
      '(lines up the charms, steps back, lines them up again)',
      'Do you like today’s outfit? One a day, in order. Saves m… saves me thinking.',
      '(pretends to watch the sea, actually watching your pockets)',
      'That jingle was my bell. Nobody dropped anything. I checked. Twice.',
    ],
    ja: [
      '（空気を数えて）一、二、三……あ、いや、波を数えてただけ。',
      '（お金の袋をちらっとのぞいて、すぐに口を結ぶ）',
      'まだいる？ならいいんだ。怖かったわけじゃないよ。',
      '（チャームをきれいに並べて、一歩下がって、また並べ直す）',
      '今日の服、似合ってる？一日一着、順番に着るんだ。節約……考える手間のね。',
      '（海を見ているふりをして、本当はあなたのポケットを見ている）',
      'いまのチリンは私の鈴。何か落ちた音じゃないよ。確かめたから。二回。',
    ],
  },
  leave: {
    'zh-tw': [
      '慢走！下次帶朋友來。人多……熱鬧嘛。',
      '要走了喔？我也差不多要忙了。（沒有客人）',
      '記得再來！我都在。船票的事，我們先不談。',
      '橋那邊慢慢騎。車壞了我不會修，我先講。',
      '走好走好，這邊沒有門檻。生意上的也沒有。',
    ],
    en: [
      'Take care! Bring friends next time. A crowd is… lively.',
      'Leaving? I was about to get busy anyway. (There are no other customers.)',
      'Come back soon! I’m always here. Let’s not talk about the boat fare.',
      'Take the bridge slowly. If your bike breaks, I can’t fix it. Just so you know.',
      'Mind how you go. There’s no doorstep here. We have no barriers to entry at all.',
    ],
    ja: [
      '気をつけて！次は友だちも連れてきて。大勢のほうが……にぎやかだし。',
      'もう行くの？私もそろそろ忙しくなるところだったし。（お客さんはいない）',
      'また来てね！いつでもいるよ。船の切符の話は、また今度。',
      '橋のところはゆっくりね。自転車が壊れても直せないから、先に言っておく。',
      '足元に気をつけて。うちは敷居がないんだ。商売のほうも、低すぎるくらい。',
    ],
  },
  why: {
    'zh-tw': [
      '我是來考察的。考察了三年，還沒考察完。',
      '其實我是老闆的兒子。老闆？老闆也是我。',
      '我搭船要去賺大錢，睡過頭，坐到這裡。',
      '你問這個要……沒有，不用，你問你問。',
      '算命的說我靠海會發財。他沒說要等多久。',
      '本來想開在山上，後來發現東西要自己搬上去。',
      '你問第幾次了？我每次講的都是真的。……大概都是。',
    ],
    en: [
      'I’m here on market research. Three years in. Still researching.',
      'Actually, I’m the owner’s son. The owner? Also me.',
      'I was on a boat to go get rich. Overslept. Missed my stop.',
      'That question will be… no, nothing. Go ahead, ask away.',
      'A fortune teller said I’d get rich by the sea. They didn’t say how long it takes.',
      'I wanted to open up on the mountain. Then I found out I’d have to carry everything myself.',
      'How many times have you asked now? Everything I’ve told you is true. …Most of it.',
    ],
    ja: [
      '市場調査に来たんだ。三年たつけど、まだ終わらない。',
      '実は私、店長の息子なんだ。店長？店長も私。',
      '大もうけしに船に乗ったら、寝過ごしてここに着いた。',
      'その質問は……いや、いらない。どうぞどうぞ、聞いて。',
      '占い師に、海のそばで金持ちになるって言われたんだ。いつかは聞いてない。',
      '本当は山の上に出したかった。荷物を自分で運ぶと知るまでは。',
      'それ聞くの、何回目？毎回本当のことを言ってるよ。……だいたいは。',
    ],
  },
  complete: {
    'zh-tw': [
      '全部集滿？！我宣布你是本店最重要的客人。（默默闔上帳本）',
      '恭喜！本來想送你一個大獎，可是最大的獎你都拿走了。',
      '全部都齊了？我去後面確認一下庫存。……後面沒有東西了。我站一下就好。',
    ],
    en: [
      'The whole set?! I hereby declare you my most important customer. (quietly closes the ledger)',
      'Congratulations! I’d give you a grand prize, but you already took them all.',
      'You have them all? Let me check the stock in the back. …There’s nothing left back there. I’ll just stand here for a moment.',
    ],
    ja: [
      '全部そろった？！あなたを当店で一番大切なお客さまに認定します。（そっと帳簿を閉じる）',
      'おめでとう！大賞をあげたいけど、一番いいのは全部あなたが持っていった。',
      '全部そろった？裏の在庫を見てくる。……もう何もなかった。ちょっと立たせて。',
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
  hole: {
    'zh-tw': [
      '這個？哥布林的地道。牠說牠早就在這裡挖了，我說我早就在這裡開店了。……我們決定不要再討論。',
      '另一頭在龍那座塔的旁邊。走路要繞一大圈，鑽這裡一下就到。過路費？沒有。我只是問過。',
      '旁邊那幾包是龍吃剩的魚骨頭。牠丟了就走，也不留張收據。',
      '骨頭要拿來做什麼？先放著。人家送上門的東西，我不會急著問為什麼。',
      '頭不要伸進去看。上次我伸進去，牠剛好要出來，我們兩個都叫了。牠叫得比較大聲。……差不多大聲。',
    ],
    en: [
      'This? It’s the goblin’s tunnel. It says it was digging here first. I say I opened shop here first. …We agreed to stop discussing it.',
      'The other end is next to the dragon’s tower. It’s a long way round on foot, and no time at all through here. A toll? No. I only asked.',
      'Those sacks are fishbones, the dragon’s leftovers. The goblin drops them off and goes. Never leaves a receipt.',
      'What are the bones for? They can sit there for now. When something turns up at my door, I don’t rush to ask why.',
      'Don’t stick your head in. Last time I did, the goblin was on its way out, and we both screamed. It was louder. …About the same.',
    ],
    ja: [
      'これ？ゴブリンの地下道だよ。向こうは先に掘ってたって言うし、私は先に店を出してたって言う。……もう話し合わないことにした。',
      '反対側は、竜のいる塔のすぐ横。歩くとぐるっと遠回り、ここを通ればあっという間。通行料？ないよ。聞いてみただけ。',
      '横の袋は、竜が食べ残した魚の骨。ぽいっと置いて、すぐ帰るんだ。受け取りも書かずに。',
      '骨を何に使うかって？とりあえず置いてある。向こうから届いたものに、あわてて理由は聞かない主義。',
      '頭は入れないほうがいいよ。前にのぞいたら、ちょうど出てくるところで、二人とも叫んだ。向こうのほうが大声だった。……同じくらいかも。',
    ],
  },
  locked: {
    'zh-tw': [
      '這張後面是誰？我不能說。我答應過牠們……其實沒有，我就是想看你猜。',
      '問號那張喔？你拍到本人，我才翻給你看。',
      '別掀別掀，風吹開的不算。去外面找找看嘛。',
      '給你一個提示：牠在島上。……我已經很大方了喔。',
    ],
    en: [
      'Who’s behind this card? I can’t say. I promised them… actually, I didn’t. I just want to watch you guess.',
      'The question mark? Get a photo of the real one and I’ll flip it for you.',
      'No peeking. It doesn’t count if the wind lifts it. Go look around outside.',
      'Here’s a hint: it’s on the island. …I’m being very generous.',
    ],
    ja: [
      'このカードの裏は誰かって？言えない。約束したから……してないけど。当ててほしいだけ。',
      'はてなのカード？本人を撮ってきたら、めくって見せるよ。',
      'めくらないで。風でめくれたのは数えないよ。外で探しておいで。',
      'ヒントをあげる。島のどこかにいる。……これでも大サービスだよ。',
    ],
  },
  morning: {
    'zh-tw': [
      '早安！第一個客人會帶來好運。昨天的第一個也是你嗎？',
      '早上的海風最好，我都多吸幾口，把昨天沒吸到的補回來。',
      '我天亮就開店了。沒有人叫我，是我自己睡不著，在想事情。',
      '早餐吃了沒？我吃香蕉。皮我留著，總會用到。',
    ],
    en: [
      'Good morning! The first customer of the day brings good luck. Was yesterday’s first customer you too?',
      'The morning breeze is the best. I take a few extra breaths to make up for yesterday.',
      'I opened at first light. Nobody woke me. I couldn’t sleep. I had things on my mind.',
      'Had breakfast? I had a banana. I kept the peel. It’ll come in handy someday.',
    ],
    ja: [
      'おはよう！最初のお客さんは福を運んでくるんだ。昨日の最初も、あなただった？',
      '朝の潮風は最高だよ。昨日吸いそびれた分まで、多めに吸ってる。',
      '夜明けから開けてるよ。起こされたわけじゃない。考えごとで眠れなくて。',
      '朝ごはん食べた？私はバナナ。皮は取ってある。いつか使うから。',
    ],
  },
  noon: {
    'zh-tw': [
      '太陽這麼大還出來騎車，帽子戴好。曬昏了我……我會扶你啦。',
      '下午是客人最多的時候。你看，有你。',
      '櫃檯曬得暖暖的，打個盹剛剛好。我沒有睡，我是閉著眼睛盤點。',
      '屋簷下這塊影子最涼，借你躲。不用登記。',
    ],
    en: [
      'Riding in this sun? Wear a hat. If you faint, I’ll… all right, I’ll catch you.',
      'Afternoons are our busiest time. See? You’re here.',
      'The counter’s nice and warm, just right for a nap. I wasn’t asleep. I was taking inventory with my eyes closed.',
      'This patch of shade is the coolest. You can borrow it. No need to sign for it.',
    ],
    ja: [
      'こんな日差しの中を走ってきたの。帽子かぶって。倒れたら……まあ、支えてあげるよ。',
      '午後は一番混む時間なんだ。ほら、あなたがいる。',
      'カウンターがぽかぽかで、昼寝にちょうどいい。寝てないよ。目をつぶって在庫を数えてた。',
      '軒下のこの日陰が一番涼しいよ。貸してあげる。記帳はいらない。',
    ],
  },
  evening: {
    'zh-tw': [
      '太陽下山了，來整理一下今天的帳……今天的照片。',
      '傍晚的海金光閃閃，我每天都站到最前面看。',
      '晚餐時間還來看我，我很感動。沒有要請客的意思，就是感動。',
      '燈籠什麼時候點，我抓得很準。早一分鐘，就多燒一分鐘。',
    ],
    en: [
      'The sun’s down. Time to go over today’s book… today’s photos.',
      'The sea turns to gold in the evening. I stand right at the front to watch. Every day.',
      'You came to see me at dinner time. I’m touched. I’m not offering dinner. Just touched.',
      'I’m very precise about when to light the lantern. A minute early is a minute more of burning.',
    ],
    ja: [
      '日が暮れた。今日の帳簿……今日の写真を整理しなきゃ。',
      '夕方の海は金色に光るんだ。毎日、一番前で見てる。',
      '夕ごはんの時間に来てくれるなんて、感動した。おごるとは言ってない。感動しただけ。',
      'ちょうちんをつける時間にはうるさいんだ。一分早いと、一分よけいに燃える。',
    ],
  },
  late: {
    'zh-tw': [
      '這麼晚還不睡？我是在顧店，你是在做什麼。',
      '小聲一點，大家都睡了，鈴鐺我也用手捏著。（叮）……沒捏好。',
      '星星我數到一半就會亂掉。數別的我都不會亂。',
      '晚上騎車慢一點。看到地上亮亮的先別撿，那可能是我掉的。',
    ],
    en: [
      'Still up at this hour? I’m minding the shop. What’s your excuse?',
      'Keep it down, everyone’s asleep. I’m even holding my bell still. (ding) …Not very well.',
      'I always lose count of the stars halfway through. Only the stars. Never anything else.',
      'Ride slowly at night. If you see something shiny on the ground, leave it. It might be mine.',
    ],
    ja: [
      'こんな時間まで起きてるの？私は店番。あなたは何してるの。',
      '静かにね、みんな寝てるから。鈴も手で押さえてる。（チリン）……押さえきれなかった。',
      '星は途中で数がわからなくなる。ほかのものなら、絶対に間違えないのに。',
      '夜はゆっくり走ってね。地面で光るものを見ても拾わないで。私が落としたのかも。',
    ],
  },
  owe: {
    'zh-tw': [
      '先欠著啦，等我學會怎麼收錢，你就完蛋了。',
      '我們都這麼熟了，講這個傷感情。來，我翻一下第幾頁。',
      '不急不急。我字寫得很小，一本可以記很久。',
      '你丟得很準，每次都有水聲。一聲一聲，我都有聽到。',
    ],
    en: [
      'Put it on your tab. Once I learn how to collect, you’re in trouble.',
      'We’re friends, let’s not talk about that. Now, which page were you on…',
      'No rush, no rush. I write very small. One book lasts me a long time.',
      'You have good aim. There’s a splash every time. I’ve heard every single one.',
    ],
    ja: [
      'ツケでいいよ。お金の受け取り方を覚えたら、そのときは覚悟してね。',
      'こんなに仲がいいのに、その話をするの？えーと、何ページだったかな。',
      '急がなくていいよ。字が小さいから、一冊で長くもつんだ。',
      '投げるのが上手だね。いつも水の音がする。一回一回、ちゃんと聞こえてたよ。',
    ],
  },
  count: {
    'zh-tw': [
      '你目前欠我 {n} 顆骰子，我都記得喔。',
      '我看看……{n} 顆。字有點糊，數字很清楚。',
      '{n} 顆。我沒有特別記，是它自己留在我腦子裡。',
      '到今天是 {n} 顆。明天的，明天再說。',
    ],
    en: [
      'Dice on your tab so far: {n}. I remember every one.',
      'Let’s see… dice: {n}. The writing’s smudged, but the number is very clear.',
      'It’s {n}. I didn’t try to memorize it. It just stayed in my head.',
      'As of today: {n}. Tomorrow’s, we’ll discuss tomorrow.',
    ],
    ja: [
      'いまのツケは、サイコロ {n} 個。ぜんぶ覚えてるからね。',
      'どれどれ……{n} 個。字はにじんでるけど、数字ははっきりしてる。',
      '{n} 個。覚えようとしたわけじゃない。勝手に頭に残ってるんだ。',
      '今日までで {n} 個。明日の分は、また明日。',
    ],
  },
  none: {
    'zh-tw': [
      '廣場那箱喔？二手骰子，只許過一次願，九成新。',
      '許願要去廣場，我只管骰子。願望的事，歸噴水池管。',
      '那箱骰子放著沒人顧，也沒人拿。我有點放心，又有點難過。',
    ],
    en: [
      'The crate at the plaza? Second-hand dice. One wish each, barely used.',
      'For wishes, go to the plaza. I only handle the dice. Wishes are the fountain’s department.',
      'Nobody watches that crate, and nobody takes any. I’m relieved. And a little hurt.',
    ],
    ja: [
      '広場の箱のこと？中古のサイコロだよ。願いごとは一回だけ、ほぼ新品。',
      '願いごとなら広場へどうぞ。私の担当はサイコロだけ。願いは噴水の担当。',
      'あの箱、見張りがいないのに誰も持っていかないんだ。ほっとするような、ちょっとさびしいような。',
    ],
  },
  offer: {
    'zh-tw': ['你都換三個了，還算觀光客嗎？要不要辦張島民證？工本費……（深呼吸）……免費。'],
    en: [
      'Three charms already. Are you still a tourist? How about an Islander Card? The fee is… (deep breath) …nothing.',
    ],
    ja: [
      'もう三つも交換したね。まだ観光客のつもり？島民証、作らない？手数料は……（深呼吸）……無料。',
    ],
  },
  pass: {
    'zh-tw': [
      '不辦也沒關係，觀光客一樣什麼都能玩。想辦再跟我說，我不會一直問。（已經把印章收好了）',
    ],
    en: [
      'No problem. Tourists get to do everything, too. Tell me if you change your mind. I won’t keep asking. (already put the stamp away)',
    ],
    ja: [
      '作らなくても大丈夫。観光客でも全部遊べるから。気が変わったら言って。何度も聞いたりしないよ。（もうハンコをしまっている）',
    ],
  },
  issued: {
    'zh-tw': ['好了，歡迎搬來！照片拍得不錯，我沒有修。修圖要另外……沒有，不用。'],
    en: ['Done. Welcome home! Nice photo, too. No retouching. Retouching is ext… no, never mind.'],
    ja: [
      'できたよ、島へようこそ！写真もいい感じ。修整はしてない。修整は別料金……いや、なんでもない。',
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

/** 換到以後再點那個吊飾：摳摳還有話要講 */
export const GOT: Readonly<Record<string, Lines>> = {
  slime: {
    'zh-tw': [
      '牠在你那邊還乖嗎？掛高一點，牠看到地板就想黏上去。',
      '後來我買了一塊止滑墊。不是怕牠滑倒，是怕我滑倒。',
      '牠走過的地方會留下腳印。……牠沒有腳？那地上的是誰的？',
      '你看牠，什麼都不用做，大家就喜歡。我每天做這麼多事。（擦櫃檯）',
    ],
    en: [
      'Is it behaving? Hang it up high. It sees a floor, it sticks to it.',
      'I bought a non-slip mat after that visit. Not for it. For me.',
      'It leaves footprints everywhere. …It has no feet? Then whose are those?',
      'Look at it. It does nothing and everybody loves it. I do so much every day. (wipes the counter)',
    ],
    ja: [
      'そっちでいい子にしてる？高いところにかけてね。床を見ると、くっつきたがるから。',
      'あのあと、滑り止めマットを買ったんだ。あの子のためじゃなくて、私のため。',
      'あの子が通ると足跡が残るんだ。……足がない？じゃあ、床のこれは誰の？',
      '見てよ、何もしなくても好かれてる。私は毎日こんなに働いてるのに。（カウンターを拭く）',
    ],
  },
  mimic: {
    'zh-tw': [
      '那隻收好，包包拉鍊拉緊。不要問我怎麼知道的。',
      '我現在看到箱子都先敲三下。沒有人回答的，才可怕。',
      '牠張嘴的時候，你有沒有看到裡面有什麼？……沒有，我隨便問問。',
      '吊飾不會咬人，我試過了。試了兩次。',
    ],
    en: [
      'Keep that one somewhere safe, and zip up your bag. Don’t ask me how I know.',
      'I knock three times on every box now. It’s the ones that don’t answer that scare me.',
      'When it opened its mouth, did you see anything in there? …No reason. Just asking.',
      'The charm doesn’t bite. I tested it. Twice.',
    ],
    ja: [
      'その子はしまっておいて。カバンのチャックも閉めて。なぜ知ってるかは聞かないで。',
      'いまは箱を見たら三回ノックしてる。返事がないほうが怖いんだ。',
      'あの子が口を開けたとき、中に何か見えなかった？……いや、聞いてみただけ。',
      'チャームはかまないよ。試したから。二回。',
    ],
  },
  rock: {
    'zh-tw': [
      '你把牠掛在車上喔？那上坡辛苦你了。……吊飾是輕的？那就好。',
      '上次我跟牠說借坐一下，牠等我坐完才站起來。很有禮貌。',
      '有心事就找牠講，牠不會插嘴，頂多走掉。',
      '我現在坐石頭之前都會先問一聲。已經跟三顆普通石頭道過歉了。',
    ],
    en: [
      'You hung it on your bike? Hills must be rough. …Oh, the charm is light? Good.',
      'I asked if I could sit for a bit. It waited until I was done before standing up. Very polite.',
      'If something’s on your mind, talk to it. It never interrupts. At worst, it walks away.',
      'Now I ask before I sit on any rock. I’ve apologized to three ordinary ones so far.',
    ],
    ja: [
      '自転車につけたの？坂道が大変だね。……チャームは軽い？ならよかった。',
      'ちょっと座らせてって言ったら、私が立つまで動かずにいてくれた。礼儀正しいよ。',
      '悩みがあるなら、あの子に話すといい。口をはさまない。せいぜい、どこかへ行くだけ。',
      'いまは石に座る前に、ひと声かけてる。もう普通の石三つに謝った。',
    ],
  },
  treant: {
    'zh-tw': [
      '你拍牠的時候，牠有發現嗎？牠一定以為自己躲得很好。',
      '昨天櫃檯上多了一片葉子。我猜牠來過，不好意思叫我。',
      '島上的樹我數過，有時候會多一棵。我都當沒看到。',
      '牠要是肯進來，我請牠喝水。水我有，我有很多。（看著海）',
    ],
    en: [
      'Did it notice you taking the photo? I bet it thought it was hidden perfectly.',
      'There was a leaf on my counter yesterday. I think it stopped by and was too shy to call me.',
      'I’ve counted the trees on this island. Sometimes there’s one extra. I pretend not to notice.',
      'If it ever comes in, the water’s on me. I have water. I have a lot of water. (looks at the sea)',
    ],
    ja: [
      '撮ったとき、気づかれた？きっと、うまく隠れたつもりだったと思うよ。',
      '昨日、カウンターに葉っぱが一枚あった。来たけど、声をかけられなかったんだと思う。',
      '島の木を数えたことがある。ときどき一本多い。気づかないふりをしてる。',
      'あの子が入ってきたら、水をごちそうするよ。水ならある。たくさんある。（海を見ている）',
    ],
  },
  dragon: {
    'zh-tw': [
      '吊飾做得這麼小，看起來就很好商量。本人就……你懂的。',
      '牠從我店上面飛過去的時候，我都剛好在綁鞋帶。（沒有穿鞋）',
      '聽說龍都愛收集亮亮的東西，牠只愛魚。好可惜……我是說，好健康。',
      '你把牠掛在包包上，釣魚的人看到會不會先把魚收起來？',
    ],
    en: [
      'At charm size it looks easy to reason with. The real one is… well, you know.',
      'Whenever it flies over my shop, I happen to be tying my shoelaces. (Koko isn’t wearing shoes.)',
      'They say dragons love collecting shiny things. This one only loves fish. What a waste… I mean, how healthy.',
      'If you hang it on your bag, will people fishing hide their catch when they see you?',
    ],
    ja: [
      'チャームの大きさだと、話が通じそうに見えるね。本人は……わかるでしょ。',
      'あの子が店の上を飛ぶとき、私はいつもちょうど靴ひもを結んでる。（靴ははいていない）',
      '竜は光るものを集めるって聞いたけど、あの子は魚だけ。もったいない……いや、健康的だね。',
      'カバンにつけて歩いたら、釣りをしてる人が魚を隠すんじゃない？',
    ],
  },
  crab: {
    'zh-tw': [
      '牠今天幾點下班？我沒有要幹嘛，我隨口問問。',
      '我問牠要不要來我這裡上班，牠橫著走開了。沒有往後退，我覺得有機會。',
      '牠的夾子夾東西一定很快。我只是覺得，很適合櫃檯。',
      '牠的燈一閃一閃的，看久了會想投點什麼進去。你也會嗎？',
    ],
    en: [
      'What time does it get off work today? No reason. Just asking.',
      'I asked if it wanted to work for me. It walked off sideways. Not backwards, though. I think there’s hope.',
      'Those claws must be quick at picking things up. I’m just saying, they’d look good behind a counter.',
      'Its lights keep blinking. Look long enough and you want to put something in. You too?',
    ],
    ja: [
      'あの子、今日は何時に上がるの？別に、なんとなく聞いただけ。',
      'うちで働かないかって聞いたら、横に歩いていった。後ろに下がったわけじゃないから、脈はあると思う。',
      'あのハサミ、物をつかむのが速そうだよね。カウンターに向いてると思っただけ。',
      'あの子のライト、ずっと見てると何か入れたくなるんだ。あなたも？',
    ],
  },
};
