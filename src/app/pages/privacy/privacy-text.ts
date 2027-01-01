import type { Lang } from '../../core/i18n/langs';

/**
 * 隱私權說明的內容。程式存什麼、送什麼改了，這裡要跟著改（連同 UPDATED）。
 * 資料的格式見 tools/firestore/README.md。
 */
export const UPDATED = '2026-12-31';

export interface Section {
  title: string;
  /** 先講的話 */
  text: readonly string[];
  /** 一條一條列的 */
  list?: readonly string[];
}

export interface PrivacyText {
  title: string;
  lead: string;
  updated: string;
  local: Section;
  shared: Section;
  resident: Section;
  /** 島民證還沒開放時多這一句 */
  residentSoon: string;
  mailbox: Section;
  services: Section;
  remove: Section;
  contact: string;
}

export const PRIVACY: Readonly<Record<Lang, PrivacyText>> = {
  'zh-tw': {
    title: '隱私權說明',
    lead: '逛島不用登入，也不用留資料。你在島上存的東西，大多只放在自己的瀏覽器裡；要留給別人看、或存到雲端的，都要你按了按鈕才會送出去。',
    updated: '更新日期',
    local: {
      title: '只放在你裝置裡的',
      text: [
        '這些存在瀏覽器裡，我看不到。只有你留牌子、留身影或登入存檔時，才會送出下面寫的那幾項。清掉瀏覽資料就跟著不見，我救不回來。',
      ],
      list: [
        '你拍的照片、照片書',
        '吊飾的收集進度、許過的願、摳摳跟你聊到哪裡',
        '騎士的穿搭、最佳紀錄、第一次上島的日期',
        '主題、音效這些設定',
      ],
    },
    shared: {
      title: '你留在島上給別人看的',
      text: [
        '這兩樣都沒有名字和信箱，誰都看得到。',
        '第一次留東西時，登入系統會發一組亂數代號給你的瀏覽器，用來認出哪一筆是你的。代號會跟著那一筆公開，看不出你是誰。',
      ],
      list: [
        '秒數牌：3 個字元、秒數、最多 3 個吊飾。在小舖的「我的秒數牌」可以收回',
        '騎過的身影：這一趟的路線和穿搭。再留一次會蓋掉舊的，也可以到「刪除我的資料」那頁收回',
      ],
    },
    resident: {
      title: '島民證和 Google 登入',
      text: [
        '領島民證不用登入，也不會送出任何東西。想換手機也找得回來，才需要按 Google 登入。',
        'Google 會把你的名字、信箱、大頭貼網址和帳號編號交給登入系統（Firebase Authentication）。這些只用來認出是你，島上不會顯示。我拿不到你的密碼，也看不到你 Google 帳號裡的其他東西。',
        '登入後會存一份檔，別的訪客讀不到；資料庫是我在管的，所以我在後台看得到。裡面有：',
      ],
      list: [
        '證件上的 3 個字元',
        '第一次上島的日期',
        '換到的吊飾',
        '騎士的穿搭',
        '最後一次存檔的時間',
      ],
    },
    residentSoon: '島民證還沒開放，下面先寫開放之後會怎麼做。',
    mailbox: {
      title: '寄到部屋信箱的信',
      text: [
        '會存你填的名字（最多 12 個字）、選的句子和時間，只有我看得到。寄出去就收不回來，註銷島民證也不會刪掉信，想刪請告訴我。',
      ],
    },
    services: {
      title: '幫島做事的外部服務',
      text: [
        '島上沒有廣告，也沒有裝流量分析。跟其他網站一樣，連到下面這些服務時，對方會看到你的 IP 位址。',
      ],
      list: [
        'Firebase（Google）：放網站和資料庫，也負責登入。它的說明寫著，登入時的 IP 紀錄留幾個星期，網站的留幾個月',
        'Google Fonts：網頁的字型',
        'Google 登入：打開島民證的登入區才會連過去',
        'itch.io：在遊戲頁按了開始玩才會連過去',
      ],
    },
    remove: {
      title: '留多久、怎麼刪',
      text: ['留在島上和雲端的東西沒有期限，會放到你刪掉為止。'],
      list: [
        '註銷島民證：在證件最下面的「登出或註銷」。雲端的存檔、秒數牌、身影和登入資料會一起刪掉。Firebase 的備份最多要 180 天才會清乾淨',
        '在這台裝置登出：只是這台不記得你，雲端的還在',
        '沒登入、又換了手機或清掉瀏覽資料：你自己收不回舊的牌子了，到「刪除我的資料」那頁填表單，我來刪。表單只有我看得到，包括你填的聯絡方式，處理完就刪掉',
      ],
    },
    contact: '有問題，或想刪資料：到「刪除我的資料」',
  },
  en: {
    title: 'Privacy',
    lead: 'You can wander the island without signing in or handing over any details. Most of what you save stays in your own browser. Anything shown to others or kept in the cloud is only sent when you press a button.',
    updated: 'Last updated',
    local: {
      title: 'What stays on your device',
      text: [
        'All of this lives in your browser, where I can’t see it. Only the items listed below are sent, and only when you leave a plate or a trace, or sign in to save. Clear your browsing data and it’s gone; I can’t bring it back.',
      ],
      list: [
        'Your photos and photo book',
        'Your charm collection, your wishes, and how far you’ve got talking with Koko',
        'Your rider’s outfit, your best time, and your first day on the island',
        'Settings such as theme and sound',
      ],
    },
    shared: {
      title: 'What you leave for others to see',
      text: [
        'Neither of these carries a name or an email, and anyone can see them.',
        'The first time you leave something, the sign-in system gives your browser a random ID so it can tell which one is yours. The ID is public along with it, but it doesn’t say who you are.',
      ],
      list: [
        'Time plate: 3 characters, your time, and up to 3 charms. Take it down anytime from “My time plate” in the charm shop',
        'The trace of your ride: your route and outfit. Leaving another one replaces it, or you can take it back on the “Delete my data” page',
      ],
    },
    resident: {
      title: 'The Islander Card and Google sign-in',
      text: [
        'Getting a card needs no sign-in and sends nothing. You only sign in with Google if you want to get your card back on a new phone.',
        'Google then passes your name, email address, profile picture URL and account ID to the sign-in system (Firebase Authentication). They’re only used to recognize you and never shown on the island. I don’t get your password or see anything else in your Google account.',
        'After you sign in, a save is kept for you. Other visitors can’t read it; I run the database, so I can see it in the admin console. It holds:',
      ],
      list: [
        'The 3 characters on your card',
        'Your first day on the island',
        'The charms you’ve collected',
        'Your rider’s outfit',
        'When it was last saved',
      ],
    },
    residentSoon: 'The Islander Card isn’t open yet. This is how it will work once it is.',
    mailbox: {
      title: 'Letters to the mailbox',
      text: [
        'I keep the name you typed (up to 12 characters), the phrases you picked and the time. Only I can read them. A letter can’t be taken back once it’s sent, and giving up your card doesn’t delete it, so tell me if you want one removed.',
      ],
    },
    services: {
      title: 'Outside services that help run the island',
      text: [
        'There are no ads and no analytics here. As with any website, these services see your IP address when your browser connects to them.',
      ],
      list: [
        'Firebase (Google): hosts the site and the database, and handles sign-in. Its documentation says IP logs are kept for a few weeks for sign-in and a few months for hosting',
        'Google Fonts: the fonts on these pages',
        'Google sign-in: only loaded when you open the sign-in part of the Islander Card',
        'itch.io: only loaded when you press play on a game page',
      ],
    },
    remove: {
      title: 'How long it’s kept, and how to delete it',
      text: [
        'What you leave on the island or in the cloud has no expiry date. It stays until you delete it.',
      ],
      list: [
        'Give up the card: under “Sign out or give up the card” at the bottom of your card. Your cloud save, time plate, ride trace and sign-in are all deleted. Firebase can take up to 180 days to clear its backups',
        'Sign out on this device: this device forgets you, but the cloud save stays',
        'Never signed in, and changed phones or cleared your browser? You can’t take the old plate down yourself anymore. Fill in the form on the “Delete my data” page and I’ll delete it. Only I can read the form, including any contact details you add, and I delete it once it’s handled',
      ],
    },
    contact: 'Questions, or something you’d like deleted? Go to “Delete my data”',
  },
  ja: {
    title: 'プライバシーについて',
    lead: '島を歩くのに、ログインも登録もいりません。島で保存したものは、ほとんどが自分のブラウザの中だけに残ります。ほかの人に見せるものやクラウドに保存するものは、ボタンを押したときにだけ送られます。',
    updated: '更新日',
    local: {
      title: 'お使いの端末にだけ残るもの',
      text: [
        'ブラウザの中に保存され、私には見えません。札や走った姿を残すとき、ログインして保存するときにだけ、下に書いた項目が送られます。閲覧データを消すと一緒に消え、元には戻せません。',
      ],
      list: [
        '撮った写真と写真帳',
        'チャームの集まり具合、願いごと、ココとの会話の進み具合',
        'ライダーの服装、ベストタイム、はじめて島に来た日',
        'テーマや効果音などの設定',
      ],
    },
    shared: {
      title: '島に残して、ほかの人に見えるもの',
      text: [
        'どちらにも名前やメールアドレスは付かず、だれでも見られます。',
        'はじめて何かを残すとき、ログインの仕組みがブラウザにランダムな番号を発行し、どれが自分のものかを見分けます。番号も一緒に公開されますが、だれなのかは分かりません。',
      ],
      list: [
        'タイム札：3 文字、タイム、チャーム 3 個まで。チャーム屋さんの「私のタイム札」からいつでも外せます',
        '走った姿：そのときのルートと服装。もう一度残すと古いものと入れ替わり、「データを消す」のページで外すこともできます',
      ],
    },
    resident: {
      title: '島民証と Google ログイン',
      text: [
        '島民証を作るのにログインはいらず、何も送られません。スマホを替えても戻せるようにしたいときだけ、Google でログインします。',
        'ログインすると、名前、メールアドレス、プロフィール写真の URL、アカウントの番号が Google からログインの仕組み（Firebase Authentication）に渡ります。本人だと見分けるためだけに使い、島には表示しません。パスワードや、Google アカウントのほかの中身は私には見えません。',
        'ログイン後は、次の内容を保存します。ほかの訪問者には読めません。データベースは私が管理しているので、管理画面からは見えます。',
      ],
      list: [
        '島民証の 3 文字',
        'はじめて島に来た日',
        '交換したチャーム',
        'ライダーの服装',
        '最後に保存した時刻',
      ],
    },
    residentSoon: '島民証はまだ始まっていません。始まったあとの扱いを、先に書いておきます。',
    mailbox: {
      title: '郵便受けへの手紙',
      text: [
        '書いた名前（12 文字まで）、選んだ文、時刻を保存し、読めるのは私だけです。出した手紙は取り戻せず、島民証を返納しても消えません。消したいときは知らせてください。',
      ],
    },
    services: {
      title: '島を支えている外部サービス',
      text: [
        '島には広告もアクセス解析もありません。ほかのサイトと同じく、次のサービスにつながるときは相手に IP アドレスが伝わります。',
      ],
      list: [
        'Firebase（Google）：サイトとデータベースの置き場所で、ログインも担当します。公式の説明によると、IP の記録はログインが数週間、サイトが数か月残ります',
        'Google Fonts：ページの文字のフォント',
        'Google ログイン：島民証のログイン欄を開いたときだけ読み込みます',
        'itch.io：ゲームのページでプレイを押したときだけ読み込みます',
      ],
    },
    remove: {
      title: '残る期間と消し方',
      text: ['島やクラウドに残したものに期限はなく、消すまで残ります。'],
      list: [
        '島民証を返納する：島民証のいちばん下の「ログアウト・返納」から。クラウドの保存内容、タイム札、走った姿、ログイン情報がまとめて消えます。Firebase のバックアップから消えるまで、最長 180 日かかります',
        'この端末でログアウト：この端末が忘れるだけで、クラウドには残ります',
        'ログインせずにスマホを替えたり、閲覧データを消したりした場合：古い札は自分では外せません。「データを消す」のページのフォームで知らせてもらえれば、私が消します。フォームは連絡先も含めて私だけが読み、対応が終わったら消します',
      ],
    },
    contact: '質問や、消したいデータがあるときは「データを消す」へ',
  },
};
