import type { NewsSummary } from '../content/news';
import type { Lang } from '../i18n/langs';
import { GOBLIN_OPEN } from './bone-store';
import { RESIDENT_OPEN } from './resident';
import { OPEN_SEA, type SeaIsland } from './ride';

/**
 * 公告：島上的告示牌，一兩句話講最近的事（長文放最新消息 content/news/）。
 * 新的往最上面加；id 取一個不會重複的英文短名，換了 id 就會被當成新公告再亮一次 N。
 * 首頁右上角的公告鈕只列最近 NOTICE_LIMIT 則。
 *
 * 最新消息有新文章時會自動變成一則公告（📰＋標題，見 noticeEntries），不用另外寫；
 * 想用自己的話介紹那篇文章，就在這裡寫一則連到 ['news', '<slug>'] 的，自動那則會讓位。
 */
export interface Notice {
  /** 不會重複的短名，「看過了沒」就是記這個 */
  readonly id: string;
  /** YYYY-MM-DD（台北時間） */
  readonly date: string;
  readonly text: Readonly<Record<Lang, string>>;
  /** 站內連結（語言後面那幾段，例如 ['ride', 'home']）；沒有就只是一句話 */
  readonly link?: readonly string[];
}

/** 離島開放（加進 OPEN_SEA）那天一起貼出來，一次只貼新開的那座；日期到時候改成那一天 */
const SEA_NOTICES: Readonly<Record<SeaIsland, Notice>> = {
  fuji: {
    id: 'sea-fuji',
    date: '2026-12-30',
    text: {
      'zh-tw':
        '🗻 小帆船開到富士山島了！環山公路、五合目的山路、湖邊的鳥居和五重塔，騎一圈慢慢看。碼頭有一間吊飾分店，店長說他跟摳摳不熟。',
      en: '🗻 The little sailboat now goes to Mt. Fuji Island! Ride the road around the mountain, climb to the Fifth Station, and take in the lake, the torii and the five-story pagoda. There is a charm shop branch on the pier. The shopkeeper says they hardly know Koko.',
      ja: '🗻 小さなヨットが富士山の島まで行くようになりました！山をめぐる道、五合目の山道、湖のほとりの鳥居と五重塔を、ゆっくり一周どうぞ。桟橋にはチャーム屋さんの支店も。店長は、ココのことはよく知らないそうです。',
    },
    link: ['ride', 'fuji'],
  },
  cape: {
    id: 'sea-cape',
    date: '2026-12-30',
    text: {
      'zh-tw':
        '🗼 小帆船開到燈塔岬了！白色斷崖上有步道，岬角有會轉的燈塔，台地上還有羊。碼頭有一間吊飾分店，店長說他跟摳摳不熟。',
      en: '🗼 The little sailboat now goes to Lighthouse Cape! There is a trail along the white cliffs, a lighthouse with a turning light, and sheep up on the plateau. There is a charm shop branch on the pier. The shopkeeper says they hardly know Koko.',
      ja: '🗼 小さなヨットが灯台の岬まで行くようになりました！白い崖の上の小道、光が回る灯台、台地にはヒツジもいます。桟橋にはチャーム屋さんの支店も。店長は、ココのことはよく知らないそうです。',
    },
    link: ['ride', 'cape'],
  },
  sunflower: {
    id: 'sea-sunflower',
    date: '2026-12-30',
    text: {
      'zh-tw':
        '🌻 小帆船開到向日葵島了！丘陵上一排排向日葵都朝著南邊，還有紅色穀倉和會轉的風車。碼頭有一間吊飾分店，店長說他跟摳摳不熟。',
      en: '🌻 The little sailboat now goes to Sunflower Island! Rows of sunflowers all face south across the hills, with a red barn and a turning windmill. There is a charm shop branch on the pier. The shopkeeper says they hardly know Koko.',
      ja: '🌻 小さなヨットがひまわりの島まで行くようになりました！丘に並ぶひまわりはみんな南向き。赤い納屋と、くるくる回る風車もあります。桟橋にはチャーム屋さんの支店も。店長は、ココのことはよく知らないそうです。',
    },
    link: ['ride', 'sunflower'],
  },
};

/** 島民證開放（RESIDENT_OPEN）那天貼出來 */
const RESIDENT_NOTICE: Notice = {
  id: 'resident-card',
  date: '2027-01-01',
  text: {
    'zh-tw':
      '🪪 吊飾小舖開始代辦島民證了！換到第 3 個吊飾，摳摳會問你要不要辦一張：選 3 個字元、蓋個章就能領，第一次上島的日期會印在上面，換到的吊飾會變成背面的印章。想換手機也帶著走，再綁 Google 帳號就好；不辦也什麼都能玩。',
    en: '🪪 The charm shop now issues Islander Cards! Once you have your third charm, Koko asks if you would like one: pick 3 characters, get it stamped, done. It shows your first day on the island, and your charms become stamps on the back. Link a Google account if you want it to follow you to a new phone. Without a card you can still do everything.',
    ja: '🪪 チャーム屋さんで島民証が作れるようになりました！3 つ目のチャームをもらうと、ココが「作る？」と聞いてきます。3 文字を選んでハンコを押したら完成。はじめて島に来た日が印刷され、チャームは裏面のハンコになります。スマホを替えても持っていきたい人は Google アカウントをつなげてください。作らなくても全部遊べます。',
  },
  link: ['ride', 'home'],
};

/** 哥布林開放（GOBLIN_OPEN）那天貼出來 */
const GOBLIN_NOTICE: Notice = {
  id: 'goblin-cleaner',
  date: '2027-01-01',
  text: {
    'zh-tw':
      '🦴 島上搬來一隻戴紅兜帽的哥布林，眼睛圓、嘴巴大，整天到處亂晃。龍現在會把吃剩的魚骨頭往塔下丟，越堆越高，堆滿了牠就裝成一整包扛走，鑽進塔邊的地道，從碼頭小舖旁邊冒出來，往摳摳的攤子邊一丟就走。逛小舖的時候可以過去看那個洞，順便問摳摳那是什麼。點哥布林一下，牠會嚇一大跳。',
    en: '🦴 A goblin in a red hood has moved to the island, all round eyes and big grin, and it wanders about all day. The dragon now drops its leftover fishbones below the tower; once the pile is full, the goblin stuffs it all into a sack, hauls it down a tunnel by the tower, pops up beside the charm shop at the pier, and dumps it next to Koko’s stall. While you’re in the shop you can go and look at the hole and ask Koko what it is. Give the goblin a tap and it jumps out of its skin.',
    ja: '🦴 島に赤いずきんのゴブリンが引っ越してきました。まんまるの目に大きな口で、一日じゅう島をうろうろ。竜が食べ残した魚の骨を塔の下に落とすようになり、山がいっぱいになるとまるごと袋に詰めて塔のそばの地下道へ。桟橋のチャーム屋さんの横から顔を出し、ココの店のわきにどさっと置いていきます。お店に入るとその穴を近くで見られるので、何なのかココに聞いてみてください。ゴブリンをタップすると、とびあがって驚きます。',
  },
  link: ['ride', 'home'],
};

export const NOTICES: readonly Notice[] = [
  ...OPEN_SEA.map((island) => SEA_NOTICES[island]).reverse(),
  ...(RESIDENT_OPEN ? [RESIDENT_NOTICE] : []),
  {
    id: 'thicker-book',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '📔 照片書加厚了！本島那本從 40 張變成 60 張，島上拍得到的每一種都貼得下。已經貼好的照片都在原位。',
      en: '📔 The photo book got thicker! The one for the home island now holds 60 photos instead of 40, enough for one of everything you can photograph here. Photos you already pasted stay right where they are.',
      ja: '📔 フォトブックが厚くなりました！この島の一冊は 40 枚から 60 枚に。島で撮れるものを全種類貼れます。もう貼ってある写真は、そのままの場所にあります。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'charm-shop',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🐒 碼頭開了一間吊飾小舖，老闆是一隻叫摳摳的猴子。拿怪物的照片來，就能換一個吊飾，一共六種。騎完一圈還可以在旁邊的架子掛上你的秒數牌，路上也會遇到其他人騎過的身影，擦身時會跟你揮手。',
      en: '🐒 A charm shop has opened at the pier, run by a monkey named Koko. Bring a photo of a monster and trade it for a charm; there are six to find. After a ride you can hang your time on the rack next door, and out on the road you may pass the ghosts of other riders. They wave.',
      ja: '🐒 桟橋にチャームのお店ができました。店主はココという名前のサルです。怪物の写真を持っていくと、チャームと交換してくれます。全部で六種類。走り終わったら、となりのラックに自分のタイムを掛けられます。道では、ほかの人が走った影とすれちがうことも。手を振ってくれます。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'follow-the-dragon',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🐉 塔頂的龍願意讓人跟了！點牠一下，就能跟著繞島、去海上抓魚，騎車時跟著飛還可以在天上拍照。島上的怪物也會理人了，不過別一直戳噗溜，牠有靠山。',
      en: '🐉 The dragon on the tower lets you tag along now! Tap it to circle the island and go fishing at sea; join from your bike and you can take photos up there, too. The monsters react when you poke them. Just don’t keep poking Puliu. It has backup.',
      ja: '🐉 塔の上の竜についていけるようになりました！タップすると、島をひとまわりしたり、海へ魚をとりに行ったり。自転車から飛び立てば、空の上で写真も撮れます。怪物たちもつつくと反応します。ただしプリウのつつきすぎにはご用心。後ろ盾がいます。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'star-lap',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '⭐ 星星挑戰不用選岔路了！車子自己認路，一趟就能把星星全部吃完，專心左右腳踩踏板就好，節奏踩穩也比以前更快。吃完會自己騎回碼頭，掛上秒數牌還能湊近看看自己那一塊。',
      en: '⭐ No more forks in the star challenge! The bike knows the way and one run passes every star, so all you do is pedal left and right, and a steady rhythm now takes you faster than before. When the last star is gone it rides itself back to the pier, and once your time plate is up you get a close look at it.',
      ja: '⭐ スターチャレンジで分かれ道を選ばなくてよくなりました！道は自転車が知っていて、ひと走りで星を全部食べられます。あとは左右の足でこぐだけ。リズムが安定すると、前よりもっと速く走れます。食べ終わると自分で桟橋へ戻り、タイムの札を掛けると、自分の札を近くで見られます。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'puliu-voice',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🫧 點一下島上的噗溜，牠會蹦起來喊自己的名字：「噗溜！」首頁和騎車的路上都點得到。晚上牠睡著了，喊出來的是夢話。',
      en: '🫧 Tap the Puliu on the island and it hops up and shouts its own name: “Puliu!” It works on the front page and along the road. At night it is fast asleep, so all you get is sleep talk.',
      ja: '🫧 島のプリウをつつくと、ぴょんと跳ねて自分の名前を叫びます。「プリウ！」トップページでも、自転車で走る道ばたでもどうぞ。夜はぐっすりなので、出てくるのは寝言です。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'rental-bikes',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🚲 碼頭的吊飾小舖旁邊多了兩排出租腳踏車，想騎車點它們就好。小舖也點得到了，一點就直接站到櫃檯前面。部屋門口那台是我自己的，拍照可以，不外借。',
      en: '🚲 Two rows of rental bikes now stand beside the charm shop on the pier, so tap them when you want to ride. The shop can be tapped too, and takes you straight to the counter. The bike by my door is my own: photos are fine, loans are not.',
      ja: '🚲 桟橋のチャーム屋さんの横に、レンタサイクルが 2 列並びました。乗りたいときはそこをタップしてください。お店もタップできて、そのままカウンターの前まで行けます。部屋の前の 1 台は私の自転車。写真はどうぞ、貸し出しはしていません。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'wardrobe-hair',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '💇 騎士的髮型從 10 種變成 30 種！公主切、狼尾、雙麻花辮、龐克頭，還有大到要先壓一下才戴得上安全帽的爆炸頭。衣櫃也多了浴衣、恐龍裝、披風和噗溜帽。車子停在碼頭的時候，隨時都能打開衣櫃換一套再出發。',
      en: '💇 The rider’s hairstyles went from 10 to 30! Princess cut, wolf cut, twin braids, a mohawk, and an afro so big it needs a squash before the helmet fits. The wardrobe also has a yukata, a dino suit, a cape and a Puliu hat, and you can open it any time you’re stopped at the pier.',
      ja: '💇 ライダーの髪型が 10 種類から 30 種類になりました！姫カット、ウルフ、三つ編みおさげ、モヒカン、それに一度押さえないとヘルメットが入らない特大アフロも。浴衣、恐竜スーツ、マント、プリウの帽子も増えました。桟橋に止まっているあいだは、いつでもクローゼットを開けて着替えられます。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'wardrobe-looks',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '👕 騎士的衣櫃大了一圈：上衣和褲裙有格子、點點、小花等花紋，眼睛和嘴巴可以自由搭配，身高和體型也能調。眉毛終於會跟著髮色變了。',
      en: '👕 The rider’s wardrobe got bigger: checks, dots, flowers and more for tops and bottoms, eyes and mouths to mix and match, plus height and build. The eyebrows finally match the hair, too.',
      ja: '👕 ライダーのクローゼットが広くなりました。トップスとボトムスにチェックや水玉、小花などの柄、目と口は自由に組み合わせ、身長と体型も選べます。まゆ毛もやっと髪の色に合うようになりました。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'sunset-and-sunrise',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🌇 島上有夕陽和日出了！白天換到夜晚，太陽會慢慢落進海裡，路燈和窗戶一盞一盞亮起來。傍晚五點半、清晨五點半來的那一小時，天色會停著等你拍，照片還會蓋上特別的印章。',
      en: '🌇 The island has sunsets and sunrises now! Switch from day to night and the sun sinks into the sea while lamps and windows light up one by one. Visit in the hour after 5:30, morning or evening, and the sky holds still for you. Photos of it get a special stamp.',
      ja: '🌇 島に夕日と日の出がやってきました！昼から夜に切り替えると、太陽がゆっくり海に沈み、街灯と窓がひとつずつ灯ります。朝と夕方の5時半から1時間は、空がそのまま待っていてくれます。写真には特別なスタンプも。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'bugs',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🦋 島上有蟲了！白天找蝴蝶、蜜蜂和蜻蜓，晚上等螢火蟲一起亮。騎太快會把牠們嚇跑，放慢一點、停下來再拍。聽說晚上路燈旁的樹幹上，偶爾還趴著一隻很少見的。',
      en: '🦋 The island has bugs now! Look for butterflies, bees and dragonflies by day, and wait for the fireflies to light up together at night. Ride too fast and they scatter, so slow down, stop, then shoot. Word is that something rare sometimes clings to a tree trunk near the street lamps after dark.',
      ja: '🦋 島に虫がやってきました！昼はチョウとミツバチとトンボ、夜はいっせいに光るホタルを探してみてください。飛ばすと逃げてしまうので、ゆっくり近づいて、止まってから撮りましょう。夜の街灯のそばの木の幹に、めずらしい一匹がいるといううわさも。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'crab-sign',
    date: '2027-01-01',
    text: {
      'zh-tw':
        '🕹️ 電玩館的街機小螃蟹頭上多了一塊「1P」。點牠會跟你討投幣，坐上去就湊成 2P；晚上沒人陪，牌子會自己倒數「CONTINUE?」。',
      en: '🕹️ The Arcade Crab now floats a 1P sign over its head. Poke it and it asks for a coin; hop on and you become 2P. At night, with nobody around, the sign counts down: CONTINUE?',
      ja: '🕹️ アーケードのカニの頭の上に「1P」の札が浮かびました。つつくとコインをねだり、背中に乗ればあなたが 2P。だれもいない夜は、札がひとりで「CONTINUE?」と数えています。',
    },
    link: ['ride', 'home'],
  },
  ...(GOBLIN_OPEN ? [GOBLIN_NOTICE] : []),
  {
    id: 'walk-and-look',
    date: '2026-12-30',
    text: {
      'zh-tw':
        '🚶 下車走路更順了！走路和轉視角分開：電腦用 WASD 走、按住滑鼠拖曳轉視角，手機左邊搖桿走、滑動畫面轉視角。從骰子廣場散步到作品陳列館，不會再卡在路邊。',
      en: '🚶 Walking around is smoother! Moving and looking are now separate: on a computer, walk with WASD and drag the mouse to look around; on a phone, use the left stick to walk and swipe to look. Stroll from the Dice Plaza up to the museum without snagging on the edge of the path.',
      ja: '🚶 自転車を降りて歩くのがスムーズになりました！歩くのと見回すのは別々に。パソコンは WASD で歩いてマウスのドラッグで見回し、スマホは左のスティックで歩いて画面のスワイプで見回します。サイコロ広場から作品展示館まで、道の端に引っかからずに散歩できます。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'museum-trail',
    date: '2026-12-29',
    text: {
      'zh-tw':
        '🥾 骰子廣場多了一條小路，過馬路就是作品陳列館，館外也能繞一圈。騎到廣場旁邊下車，慢慢走上去吧。',
      en: '🥾 A new footpath leads from the Dice Plaza, across the road and up to the museum, with a loop all the way around it. Park by the plaza, hop off and take a walk.',
      ja: '🥾 サイコロ広場から小道ができました。道路を渡れば作品展示館、建物のまわりも一周できます。広場のそばで自転車を降りて、のんびり歩いてみてください。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'river-fish-and-cliffs',
    date: '2026-12-29',
    text: {
      'zh-tw':
        '🐟 河裡有魚了！一群小魚來回游，還有一隻金橘色的大錦鯉，都可以拍照。向日葵田也變大了，海邊的高低落差換成岩石牆，有段差的地方也擺了岩石。',
      en: '🐟 There are fish in the river now! A school of small ones swims back and forth, plus one big golden koi, and you can photograph them all. The sunflower field got bigger, the cliffs by the sea are now rock faces, and rocks sit where the ground steps.',
      ja: '🐟 川に魚がいます！小魚の群れが行ったり来たり、金色の大きな鯉も一匹。どれも写真に撮れます。ひまわり畑は広くなり、海辺の段差は岩の壁になり、段差のところにも岩を置きました。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'alpine-island',
    date: '2026-12-26',
    text: {
      'zh-tw':
        '🏔️ 島北邊長出了一座高山！山腰的瀑布流成一條小河，穿過島中間流進南邊的海，海邊路和電玩館旁邊各有一座橋。龍的窩搬到了山腰，電玩館、作品陳列館和希戟羅之塔都搬到山腳下，廣場東邊還種了一片向日葵田，山背面還有個黑黑的山洞。騎車去逛逛吧。',
      en: '🏔️ A tall mountain has risen in the north of the island! A waterfall on its slope becomes a river that runs through the middle of the island and into the sea, with one bridge on the seaside road and another next to the arcade. The dragon’s nest moved up the mountainside, the arcade, the museum and Sigiroll Tower now stand at its foot, and there is a field of sunflowers east of the plaza. There is also a dark cave on the back of the mountain. Go ride around.',
      ja: '🏔️ 島の北に高い山ができました！山腹の滝は小川になって島の真ん中を流れ、南の海へ。海辺の道とゲームセンターの横に橋が一つずつかかっています。ドラゴンの巣は山の中腹へ、ゲームセンターと作品展示館、シギロールの塔は山のふもとに引っ越しました。広場の東にはひまわり畑も。山の裏には、暗い洞くつもあります。自転車で見に行こう。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'island-growth-album',
    date: '2026-12-26',
    text: {
      'zh-tw':
        '📸 多了一頁「小島成長相簿」：從 12 月重新動工到現在，島一步步長大的樣子，一個版本一張。',
      en: '📸 There is a new “Island growth album” page: how the island grew since the December restart, one version per photo.',
      ja: '📸 「島の成長アルバム」のページができました。12 月に作り直してから島が育ってきた様子を、1 バージョンにつき 1 枚。',
    },
    link: ['works', 'island-growth'],
  },
  {
    id: 'sigiroll-dragon',
    date: '2026-12-26',
    text: {
      'zh-tw':
        '🐉 希戟羅之塔重新蓋好，塔頂還住了一隻龍！牠會繞著島飛、到海上抓魚回來吃，運氣好會扛回一條巨大的魚。到了晚上，牠會飛回高山山腰的窩睡覺，想拍的話要用望遠。',
      en: '🐉 Sigiroll Tower has been rebuilt, and a dragon has moved in on top! It circles the island, catches fish at sea and brings them home, and on a lucky day hauls back an enormous one. At night it flies back to its nest on the mountainside. Bring the zoom if you want a photo.',
      ja: '🐉 シギロールの塔が新しくなり、てっぺんにドラゴンが住みつきました！島のまわりを飛び、海で魚をとって帰ってきます。運がよければ巨大な魚をかかえてくることも。夜は山の中腹の巣に帰って眠ります。写真を撮るなら望遠で。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'dice-fountain',
    date: '2026-12-25',
    text: {
      'zh-tw':
        '⛲ 骰子廣場變成噴水池了！放大一圈，中間是圓形骰塔，外圍種了一圈花。逛島時把車停在廣場旁的路邊，就能下車走進去，在池邊丟骰子許願：20 種願望、120 張籤，一天一次，抽到的收進籤簿。',
      en: '⛲ The Dice Plaza is now a fountain! It is bigger, with a round dice tower in the middle and a ring of flowers around it. In Explore mode, park by the road next to the plaza, hop off and walk in, then toss a die at the pool to make a wish: 20 wishes, 120 fortunes, once a day, and every one you draw goes into your fortune book.',
      ja: '⛲ サイコロ広場が噴水になりました！ひとまわり広がり、まん中に丸いサイコロ塔、まわりには花の輪。島めぐりで広場のそばの道に自転車を止めて降り、池のふちでサイコロを投げて願いごとができます。願いは 20 種類、おみくじは 120 枚。一日一回、引いたものはおみくじ帳に残ります。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'works-hall',
    date: '2026-12-24',
    text: {
      'zh-tw':
        '🖼️ 葉山的舊作展開幕了！2005 到 2017 年做過的軟體、遊戲、網站和圖像，36 件作品掛在島上新蓋的作品陳列館裡，點陳列館就能進去逛。',
      en: "🖼️ Hayama's early works are on show! 36 pieces of software, games, websites and graphics made between 2005 and 2017 hang in the new Works Museum on the island. Click the museum to step inside.",
      ja: '🖼️ 葉山の旧作展がオープンしました！2005 年から 2017 年までに作ったソフトウェア、ゲーム、サイト、グラフィック 36 点を、島に新しく建った作品館に飾っています。作品館をクリックすると中に入れます。',
    },
    link: ['works'],
  },
  {
    id: 'slime-king-lines',
    date: '2026-12-23',
    text: {
      'zh-tw':
        '👑 相機認得大噗溜王了！拍到牠有專屬評語。不過王很大牌，不是隨時都見得到，哪天島上的史萊姆突然變多，就是牠要來了。',
      en: '👑 Your camera now recognises the Big Puru King, and he has lines of his own. Royalty keeps its own schedule, though: when the island suddenly fills up with slimes, he is on his way.',
      ja: '👑 カメラが大ぷるる王を見分けられるようになりました！撮ると専用のコメントがもらえます。ただし王さまは気まぐれ。島のスライムが急に増えたら、おでましの合図です。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'arcade-crab',
    date: '2026-12-23',
    text: {
      'zh-tw':
        '🦀 電玩館來了新店員！四隻腳的街機小螃蟹在門口繞圈，爬累了就把腳換成輪子滑一段；晚上會倒車停好，插上線充電。逛島時把腳踏車停在牠旁邊，還可以坐上去兜風！',
      en: '🦀 The arcade has a new clerk! A four-legged Arcade Crab is doing laps out front, and when it gets tired of walking it swaps its feet for wheels. At night it backs into its bay and plugs in to charge. Park your bike beside it in Explore mode and you can hop on for a spin!',
      ja: '🦀 ゲームセンターに新しい店員が来ました！四本足のアーケードガニが店の前をぐるぐる。歩き疲れると足をタイヤに替えて走ります。夜はバックで駐車して、ケーブルをつないで充電。島めぐりで自転車をそばに停めると、背中に乗せてもらえますよ！',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'monster-lines',
    date: '2026-12-23',
    text: {
      'zh-tw':
        '📷 相機認得石頭怪和小樹精了！拍到牠們會有專屬評語。海邊那顆石頭看起來怪怪的？拍一張就知道。',
      en: '📷 Your camera now recognises the Golem and the Little Treant, and they have lines of their own. Does that rock by the sea look suspicious? Take a photo and find out.',
      ja: '📷 カメラがゴーレムと小さなトレントを見分けられるようになりました！撮ると専用のコメントがもらえます。海辺のあの石、なんだかあやしい？撮ってみればわかります。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'cave-and-trees',
    date: '2026-12-23',
    text: {
      'zh-tw':
        '🌳 島上的樹會跟著風搖了！部屋後面的大樹也長得更茂密。崖壁換上一塊塊的岩面，崖下的寶箱洞改成挖進岩壁的石拱門，長滿苔草、一排石板鋪進洞裡，旁邊還有幾棵枯木，騎到北邊去找找看吧。',
      en: '🌳 The trees now sway in the wind, and the big tree behind the room has grown fuller. The cliffs are rocky now, and the treasure cave beneath them is a mossy stone arch dug into the rock, with stepping stones leading inside and dead trees by the entrance. Ride up north and find it.',
      ja: '🌳 島の木が風にゆれるようになりました！部屋の裏の大きな木も葉がたっぷり茂りました。崖はごつごつした岩肌になり、崖下の宝箱の洞くつは苔むした石のアーチに。飛び石が奥まで続き、入り口には枯れ木も。北側まで走って探してみてください。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'ride-selfie',
    date: '2026-12-23',
    text: {
      'zh-tw':
        '🤳 騎著也能自拍了！逛島時按 🤳（鍵盤 E），鏡頭轉到前面，車子照樣往前騎，邊騎邊按快門。',
      en: '🤳 Selfies on the move! While touring, press 🤳 (or E): the camera swings round to face you and you keep riding while you snap.',
      ja: '🤳 走りながら自撮りできるようになりました！島めぐり中に 🤳（キーボードは E）を押すと、カメラが前に回って、走りながらシャッターを切れます。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'new-riders',
    date: '2026-12-23',
    text: {
      'zh-tw':
        '🚲 騎車換新人！一上島先換裝：小女孩、小男孩、大姊姊、大哥哥，衣服、帽子、背包、圍巾都能挑顏色。騎到一半停下來，還能跟景點 🤳 自拍合照。',
      en: '🚲 New riders! Dress up as soon as you land: a girl, a boy, a woman or a man, with clothes, hats, bags and scarves in your colours. Stop along the way for a 🤳 selfie with the sights.',
      ja: '🚲 ライダーが新しくなりました！島に着いたらまず着替え：女の子、男の子、お姉さん、お兄さんから選んで、服や帽子、カバン、マフラーの色も選べます。途中で止まって名所と 🤳 自撮りもどうぞ。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'news-on-board',
    date: '2026-12-22',
    text: {
      'zh-tw': '📰 最新消息一有新文章，這裡和島上的公告欄就會自動貼出來，點一下直接去讀。',
      en: '📰 New posts now show up here and on the island’s notice board automatically. Tap one to read it.',
      ja: '📰 新しい記事が出ると、ここと島の掲示板に自動で貼り出されます。タップしてそのまま読めます。',
    },
    link: ['news'],
  },
  {
    id: 'monsters',
    date: '2026-12-18',
    text: {
      'zh-tw':
        '👑 《希戟羅戰記》的怪物上島了！大噗溜王會帶著史萊姆繞島遊行，海邊有一顆會偷偷走路的石頭，部屋後面的大樹好像也躲著誰。',
      en: '👑 Monsters from Sigiroll Chronicles have moved in! The Big Puru King leads the slimes on a parade around the island, one of the beach rocks sneaks around, and someone seems to be hiding behind the big tree by the room.',
      ja: '👑 『シギロール戦記』のモンスターが島にやってきた！大ぷるる王がスライムを引き連れて島をパレード、浜辺には歩く石がひとつ。部屋の裏の大きな木にも誰か隠れているみたい。',
    },
    link: ['news', 'island-new-skin-and-monsters'],
  },
  {
    id: 'new-skin',
    date: '2026-12-18',
    text: {
      'zh-tw': '🌻 島換新皮：腳踏車的路鋪上石板，向日葵換了新模樣，草和海邊的石頭也換了顏色。',
      en: '🌻 The island got a makeover: cobblestone bike paths, new sunflowers, and fresh colors for the grass and beach rocks.',
      ja: '🌻 島が衣替え：自転車の道は石畳に、ひまわりは新しい姿に。草と浜辺の石の色も変わりました。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'photo-score-2',
    date: '2026-12-18',
    text: {
      'zh-tw':
        '📷 拍照評分改版：海、雲、石頭、樓梯都認得出來，評分卡會列出照片裡有誰；同框的明星越多，還有混搭加分。',
      en: '📷 Photo scoring got an upgrade: it now recognizes the sea, clouds, rocks and stairs, lists everyone in the shot, and gives a bonus for a good mix.',
      ja: '📷 写真の採点がパワーアップ：海・雲・石・階段もわかるようになり、写っているものを一覧で表示。いろいろ一緒に写すとミックスボーナス！',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'grass-and-sea',
    date: '2026-12-16',
    text: {
      'zh-tw': '🌱 整座島長滿了會隨風擺動的草，海也重新畫了一遍。',
      en: '🌱 The whole island is now covered in grass that sways in the wind, and the sea has been redrawn.',
      ja: '🌱 島じゅうに風にそよぐ草が生えて、海も描き直しました。',
    },
    link: ['news', 'island-grass-and-sea'],
  },
  {
    id: 'sail-soon',
    date: '2026-12-14',
    text: {
      'zh-tw': '⛵ 小帆船即將營業！離島還在整理，先到碼頭牽一台腳踏車，在本島騎一圈吧。',
      en: '⛵ The sailboat opens soon! The other islands are still being tidied up, so grab a bike at the pier for a spin around the home island first.',
      ja: '⛵ ヨット、まもなく営業！ほかの島は準備中なので、まずは桟橋の自転車で本島をひとまわりしてね。',
    },
  },
  {
    id: 'night-ride',
    date: '2026-12-14',
    text: {
      'zh-tw': '🌙 晚上也能在本島騎腳踏車了。',
      en: '🌙 You can ride around the home island at night now.',
      ja: '🌙 夜でも本島をサイクリングできるようになりました。',
    },
    link: ['ride', 'home'],
  },
  {
    id: 'photo-score',
    date: '2026-12-13',
    text: {
      'zh-tw': '📷 騎車停下來拍照，電腦會打分數、寫評語，還能貼進照片書。',
      en: '📷 Stop and take photos while you ride: the computer scores them, adds a comment, and you can paste them into your photo book.',
      ja: '📷 自転車を止めて写真を撮ると、コンピューターが採点してコメントをくれます。フォトブックにも貼れます。',
    },
    link: ['news', 'photo-critic'],
  },
  {
    id: 'wardrobe',
    date: '2026-12-13',
    text: {
      'zh-tw': '👕 騎腳踏車的人可以換裝了，男生女生都能選。',
      en: '👕 The rider can change outfits now, and you can pick a boy or a girl.',
      ja: '👕 ライダーの着せ替えができるようになりました。男の子も女の子も選べます。',
    },
  },
  {
    id: 'home-island',
    date: '2026-12-11',
    text: {
      'zh-tw': '🚲 本島放大四倍！腳踏車借你騎，有「逛島」和「挑戰」兩種玩法。',
      en: '🚲 The home island is four times bigger! Borrow a bike and choose Explore or Challenge.',
      ja: '🚲 本島が4倍に！自転車で「島めぐり」と「チャレンジ」の2つの遊び方ができます。',
    },
    link: ['ride', 'home'],
  },
];

/** 公告鈕列出幾則 */
export const NOTICE_LIMIT = 5;

/** 最近的幾則：照日期新到舊（同一天照清單裡的順序） */
export const latestNotices = (
  notices: readonly Notice[] = NOTICES,
  limit = NOTICE_LIMIT,
): Notice[] =>
  notices
    .map((notice, order) => ({ notice, order }))
    .sort((a, b) => b.notice.date.localeCompare(a.notice.date) || a.order - b.order)
    .slice(0, limit)
    .map(({ notice }) => notice);

/** 公告卡上的一則：手寫的公告或最新消息的文章，語言已經挑好 */
export interface NoticeEntry {
  readonly id: string;
  /** YYYY-MM-DD（台北時間） */
  readonly date: string;
  readonly text: string;
  readonly link?: readonly string[];
}

/** 最新消息自動變成的公告，id 前面加這個，跟手寫的分得開 */
const NEWS_ID = 'news:';

/** ISO 時間 → 台北的日期（2026-12-16T18:30:00Z → 2026-12-17） */
export const taipeiDate = (iso: string): string =>
  new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 10);

/**
 * 公告卡要列的：手寫的公告＋最新消息的文章，照日期新到舊取最近 limit 則（同一天手寫的排前面）。
 * 手寫公告已經連過去的文章就不再重複一則。
 */
export function noticeEntries(
  lang: Lang,
  news: readonly NewsSummary[],
  manual: readonly Notice[] = NOTICES,
  limit = NOTICE_LIMIT,
): NoticeEntry[] {
  const linked = new Set(
    manual.flatMap((n) => (n.link?.length === 2 && n.link[0] === 'news' ? [n.link[1]] : [])),
  );
  const fromNews: Notice[] = news
    .filter((post) => !linked.has(post.slug))
    .map((post) => {
      const text = `📰 ${post.title}`;
      return {
        id: NEWS_ID + post.slug,
        date: taipeiDate(post.date),
        text: { 'zh-tw': text, en: text, ja: text },
        link: ['news', post.slug],
      };
    });
  return latestNotices([...manual, ...fromNews], limit).map((n) => ({
    id: n.id,
    date: n.date,
    text: n.text[lang],
    link: n.link,
  }));
}

/** 2026-12-14 → 2026.12.14（三種語言都看得懂） */
export const noticeDate = (date: string): string => date.replaceAll('-', '.');

const SEEN_KEY = 'hayama.notices.seen';

/** 看過哪幾則公告（記在訪客自己的瀏覽器；無痕模式或伺服器端就當作都沒看過） */
export const seenNotices = {
  get(): string[] {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
      return Array.isArray(data) ? data.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  },
  /**
   * 記下這幾則看過了。只留手寫公告和這次看到的，拿掉的公告、擠出卡片的舊文章 id 不會越積越多
   */
  add(ids: readonly string[]): void {
    const alive = new Set([...NOTICES.map((n) => n.id), ...ids]);
    const seen = [...new Set([...this.get(), ...ids])].filter((id) => alive.has(id));
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch {
      // 存不了就算了，頂多下次 N 還亮著
    }
  },
};
