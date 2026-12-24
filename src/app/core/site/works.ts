import type { Lang } from '../i18n/langs';

/** 展廳（分類）。順序就是頁面上展廳的順序 */
export const WORK_WINGS = ['software', 'game', 'web', 'graphics'] as const;
export type WorkWing = (typeof WORK_WINGS)[number];

type Text = Record<Lang, string>;

export interface Work {
  /** 圖片檔名（public/works/<圖>.jpg）；第一張是主圖，其餘是附圖 */
  images: readonly string[];
  /** 展覽名稱；中文名稱的作品三語各寫一份，英文專有名詞就只寫 name */
  name: string | Text;
  wing: WorkWing;
  /** 做的年份；記不清楚的就不寫 */
  year?: number;
  tech: readonly string[];
  /** 只放還活著的連結 */
  url?: string;
  desc: Text;
}

/**
 * 葉山的舊作展（原本在 hayamamkt/portfolios 的 2017 年版作品集）。
 * 依年份新到舊；沒寫年份的排在該展廳最後。
 */
export const WORKS: readonly Work[] = [
  {
    images: ['synbe'],
    name: 'Synbe',
    wing: 'software',
    year: 2017,
    tech: ['Adobe XD'],
    desc: {
      'zh-tw':
        '旅遊服務軟體應用規劃。從原本依賴於車用裝置的景點分享功能，擴展成可以獨立運作的旅遊服務。',
      en: 'Concept design for a travel service app. It grows a sightseeing-sharing feature that used to depend on in-car devices into a standalone travel service.',
      ja: '旅行サービスアプリの企画。もともと車載機器に頼っていたスポット共有機能を、単体で動く旅行サービスへ広げた。',
    },
  },
  {
    images: ['epior'],
    name: 'Epior',
    wing: 'software',
    year: 2016,
    tech: ['iOS', 'Swift', 'Eclair', 'Ruby'],
    desc: {
      'zh-tw':
        '客戶問題回報系統。包含了兩個手機平台，以及使用 Redmine 架設的後端。我參與了 iOS 版本的開發，與後台 Redmine plugin 的撰寫。',
      en: 'A customer issue-reporting system with apps on two mobile platforms and a Redmine-based backend. I worked on the iOS app and wrote the Redmine plugin for the back office.',
      ja: '顧客の問題報告システム。モバイル 2 プラットフォームのアプリと、Redmine で構築したバックエンドで構成。私は iOS 版の開発と、管理側の Redmine プラグインを担当した。',
    },
  },
  {
    images: ['eclair_arch'],
    name: 'Eclair',
    wing: 'software',
    year: 2016,
    tech: ['iOS', 'Swift', 'CocoaPod'],
    desc: {
      'zh-tw':
        '因為察覺到部門內同事在處理很多非同步呼叫時，不管是程式碼或是邏輯處理，都有很多交錯混亂的地方。因此藉著學習 Swift 的機會，設計了一個小型架構：能夠表達規劃階段流程圖的程式碼、單向的 UI 資料綁定。',
      en: 'My teammates were tangled up in code and logic whenever they handled many asynchronous calls. So, while learning Swift, I designed a small framework: code that reads like the flowchart drawn at planning time, plus one-way UI data binding.',
      ja: '同僚が多くの非同期呼び出しを扱うとき、コードもロジックも入り組んでしまうことに気づいた。そこで Swift を学ぶ機会に小さなフレームワークを設計した。設計段階のフローチャートをそのまま表現できるコードと、単方向の UI データバインディングが特徴。',
    },
  },
  {
    images: ['eztalk'],
    name: 'EZ-Talk Desktop',
    wing: 'software',
    year: 2015,
    tech: ['JavaScript', 'React', 'Alt', 'Socket', 'Webpack', 'Electron'],
    desc: {
      'zh-tw':
        '通訊軟體桌面版。使用前端的技術搭配 Electron 來發布桌面版軟體。負責前期的架構規劃和部分功能實作，如發送／播放語音訊息等。',
      en: 'The desktop edition of a messaging app, built with web front-end tech and Electron. I handled the early architecture and some features, such as sending and playing voice messages.',
      ja: 'メッセージングアプリのデスクトップ版。フロントエンド技術と Electron でデスクトップ向けに配布した。初期のアーキテクチャ設計と、音声メッセージの送信・再生などの機能を担当。',
    },
  },
  {
    images: ['purity'],
    name: 'Purity',
    wing: 'software',
    tech: ['ActionScript', 'PureMVC'],
    url: 'https://github.com/hayamaht/Purity',
    desc: {
      'zh-tw':
        '以 PureMVC 為基底修改的框架。特點是簡化原本框架啟動需要的流程，以及可以透過外部的 JSON 檔案來安排應用程式的 UI。',
      en: 'A framework adapted from PureMVC. It simplifies the startup steps of the original and lets an external JSON file lay out the application UI.',
      ja: 'PureMVC をベースに改造したフレームワーク。元の起動手順を簡略化し、外部の JSON ファイルでアプリの UI を組めるのが特徴。',
    },
  },
  {
    images: ['spicejar'],
    name: 'Spicejar',
    wing: 'software',
    tech: ['ActionScript', 'Parsley'],
    desc: {
      'zh-tw': '以 Parsley 為基底的 Flash 應用程式架構。',
      en: 'A Flash application framework built on Parsley.',
      ja: 'Parsley をベースにした Flash アプリケーションのフレームワーク。',
    },
  },
  {
    images: ['brownie'],
    name: 'Brownie',
    wing: 'software',
    year: 2011,
    tech: ['ActionScript'],
    desc: {
      'zh-tw': '支援其他部門時所設計的框架。用來製作拉霸遊戲。',
      en: 'A framework I designed while supporting another department, used to make slot machine games.',
      ja: '他部署を支援するときに設計したフレームワーク。スロットゲームの制作に使った。',
    },
  },
  {
    images: ['evaair_crew'],
    name: {
      'zh-tw': '長榮航空服勤單位資訊顯示系統',
      en: 'EVA Air Crew Information Display System',
      ja: 'エバー航空 乗務員向け情報表示システム',
    },
    wing: 'software',
    year: 2011,
    tech: ['Flash', 'ActionScript', 'Parsley', 'PHP', 'MySQL', 'Flex'],
    desc: {
      'zh-tw':
        '簡化管理作業及宣達各事項，並提供空勤組員多元化資訊，於報到中心液晶螢幕顯示器，提供電子化資訊服務，以改善現行人工作業並整合訊息佈達。前端由 Flash 顯示資訊；後端由 PHP 來處理交通、天氣等資料。還有一個使用 Flex 製作的後台操作介面。',
      en: 'Digital signage at the crew check-in center that streamlines administration, announces notices and gives flight crews a range of information, replacing manual work. The front end is Flash; the back end is PHP, which handles traffic, weather and other data. There is also an admin interface built with Flex.',
      ja: '乗務員の報告センターにある液晶ディスプレイで、各種連絡や情報を電子的に表示し、管理作業の簡素化と手作業の改善を図るシステム。フロントエンドは Flash、バックエンドは PHP で交通や天気などのデータを処理する。Flex 製の管理画面もある。',
    },
  },
  {
    images: ['rbuzz'],
    name: 'RadiationBuzz',
    wing: 'software',
    year: 2011,
    tech: ['iOS', 'Objective-C', 'PHP', 'MySQL', 'Web Crawler'],
    desc: {
      'zh-tw':
        '後端使用 PHP 自動抓取原能會輻射數值資料，讓前端手機 App 可以顯示輻射數值，並會在數值超標時，發送通知。（現已下架）',
      en: 'A PHP back end automatically collects radiation readings from the Atomic Energy Council so the mobile app can show them and send a notification when a value exceeds the limit. (No longer available.)',
      ja: 'バックエンドの PHP で原子力委員会の放射線量データを自動取得し、モバイルアプリに表示、基準値を超えると通知を送る。（現在は配信終了）',
    },
  },
  {
    images: ['uniair_infogate'],
    name: {
      'zh-tw': 'UniAir InfoGate',
      en: 'UNI Air InfoGate',
      ja: 'UNI Air InfoGate',
    },
    wing: 'software',
    year: 2010,
    tech: ['Flash', 'ActionScript', 'Parsley', 'PHP', 'MySQL', 'Flex'],
    desc: {
      'zh-tw':
        '立榮航空國內登機航班資訊顯示系統。前端由 Flash 顯示資訊；後端由 PHP 來處理資料。還有使用 Flex 製作的後台操作介面。',
      en: 'A boarding-flight information display system for UNI Air domestic flights. The front end is Flash, the back end is PHP, and there is an admin interface built with Flex.',
      ja: '立栄航空の国内線搭乗案内表示システム。フロントエンドは Flash、バックエンドは PHP でデータを処理する。Flex 製の管理画面もある。',
    },
  },
  {
    images: ['vm'],
    name: {
      'zh-tw': '悠遊卡＋販賣機',
      en: 'EasyCard Vending Machine',
      ja: '悠遊カード対応の自動販売機',
    },
    wing: 'software',
    year: 2009,
    tech: ['C#', '.NET', 'NAMA', 'RS-232'],
    desc: {
      'zh-tw':
        '透過悠遊卡付費購買販賣機內的商品。這是個實驗性質的專案，雖然是完全不熟悉的領域，但是過程中還滿有趣的。（圖片為示意圖，非當時狀況）',
      en: 'Pay for vending machine items with an EasyCard. It was an experimental project in a field I knew nothing about, but it turned out to be a lot of fun. (The image is an illustration, not the actual setup.)',
      ja: '悠遊カードで自動販売機の商品を購入できるようにした実験的なプロジェクト。まったく未経験の分野だったが、やってみるととても面白かった。（画像はイメージで、当時の様子ではありません）',
    },
  },
  {
    images: ['tv-scheduling'],
    name: {
      'zh-tw': '醫院電視開關機排程管理系統',
      en: 'Hospital TV Power Scheduling System',
      ja: '病院テレビの電源スケジュール管理システム',
    },
    wing: 'software',
    year: 2008,
    tech: ['C#', '.NET'],
    desc: {
      'zh-tw':
        '建立一個可以排程並透過網路發送指令開關電視，以便讓醫院人員不需要實際走訪所有電視做開關機的動作。（圖片為示意圖，非當時狀況）',
      en: 'A system that schedules power on/off commands and sends them to TVs over the network, so hospital staff no longer need to walk around switching every TV by hand. (The image is an illustration, not the actual setup.)',
      ja: 'テレビの電源オン・オフをスケジュールしてネットワーク経由で送信し、病院のスタッフが一台ずつ回って操作しなくて済むようにしたシステム。（画像はイメージで、当時の様子ではありません）',
    },
  },

  {
    images: ['sdota_01', 'sdota_02', 'sdota_03'],
    name: { 'zh-tw': '賽車', en: 'Racing Game', ja: 'レースゲーム' },
    wing: 'game',
    year: 2015,
    tech: ['Cocos 2D-X', 'C'],
    desc: {
      'zh-tw':
        '針對中國客戶開發的手機賽車遊戲。設計了一個架構以便讀取 XML（由 UI 編排工具所產生） 後將 UI 元件配置到畫面上，並使之可以操作。',
      en: 'A mobile racing game made for a client in China. I designed a structure that reads XML (produced by a UI layout tool), places the UI components on screen and makes them interactive.',
      ja: '中国のクライアント向けに開発したモバイルレースゲーム。UI レイアウトツールが出力した XML を読み込み、UI 部品を画面に配置して操作できるようにする仕組みを設計した。',
    },
  },
  {
    images: ['pool_ace', 'pool_ace2'],
    name: 'Pool Ace',
    wing: 'game',
    year: 2013,
    tech: ['Flash', 'ActionScript', 'PureMVC', 'Facebook SDK'],
    desc: {
      'zh-tw': '使用 Flash 製作，上架於 Facebook 的撞球遊戲。主要是負責 UI。',
      en: 'A pool game made with Flash and released on Facebook. I was mainly in charge of the UI.',
      ja: 'Flash で制作し、Facebook で公開したビリヤードゲーム。主に UI を担当した。',
    },
  },
  {
    images: ['airline_fantasy'],
    name: 'Airline Fantasy',
    wing: 'game',
    year: 2012,
    tech: ['Flash', 'ActionScript', 'PureMVC', 'Facebook SDK', 'Stage 3D'],
    desc: {
      'zh-tw': '使用 Flash 製作，上架於 Facebook 的飛機養成遊戲，目前已經下架。主要是負責 UI。',
      en: 'An airplane-raising game made with Flash and released on Facebook; it has since been taken down. I was mainly in charge of the UI.',
      ja: 'Flash で制作し、Facebook で公開した飛行機育成ゲーム。現在は配信終了。主に UI を担当した。',
    },
  },

  {
    images: ['aluthu'],
    name: {
      'zh-tw': '東海就業輔導暨校友室網站',
      en: 'THU Career Services & Alumni Office Website',
      ja: '東海大学 就職支援・同窓会室サイト',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'PHP', 'MySQL', 'Drupal', 'Photoshop'],
    desc: {
      'zh-tw': '使用 Drupal 來搭建網站，自己修改版型。',
      en: 'Built on Drupal with a theme I modified myself.',
      ja: 'Drupal でサイトを構築し、テンプレートは自分で改造した。',
    },
  },
  {
    images: ['alumail'],
    name: {
      'zh-tw': '東海校友信箱申請網站',
      en: 'THU Alumni Email Signup Website',
      ja: '東海大学 同窓生メール申請サイト',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'PHP', 'MySQL', 'LDAP', 'Photoshop'],
    desc: {
      'zh-tw':
        '由於對 Framework 有興趣，決定拿這個專案來手工刻一個來練習看看。裡頭有些做法和概念取自於 Drupal、CodeIgniter。',
      en: 'I was curious about frameworks, so I used this project to hand-build one for practice. Some of its approaches and ideas come from Drupal and CodeIgniter.',
      ja: 'フレームワークに興味があり、練習としてこのプロジェクトで自作してみた。一部のやり方や考え方は Drupal と CodeIgniter から取り入れている。',
    },
  },
  {
    images: ['csiethu_web'],
    name: {
      'zh-tw': '東海資工官網',
      en: 'THU CSIE Department Website',
      ja: '東海大学 情報工学科の公式サイト',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'PHP', 'MySQL', 'Drupal', 'Photoshop'],
    desc: {
      'zh-tw': '使用 Drupal 來搭建網站，自己修改版型。（現已改版）',
      en: 'Built on Drupal with a theme I modified myself. (Since redesigned.)',
      ja: 'Drupal でサイトを構築し、テンプレートは自分で改造した。（現在はリニューアル済み）',
    },
  },
  {
    images: ['mascot_poll'],
    name: {
      'zh-tw': '東海資工吉祥物票選網站',
      en: 'THU CSIE Mascot Poll Website',
      ja: '東海大学 情報工学科マスコット投票サイト',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Photoshop', 'PHP', 'MySQL'],
    desc: {
      'zh-tw': '做了票選網站來讓系上同學票選吉祥物。目前已不在線上。',
      en: 'A voting site where students in the department chose their mascot. No longer online.',
      ja: '学科の学生がマスコットを投票で決めるためのサイト。現在は公開していない。',
    },
  },
  {
    images: ['hpclab'],
    name: {
      'zh-tw': '高效能計算實驗室',
      en: 'High Performance Computing Lab',
      ja: 'ハイパフォーマンスコンピューティング研究室',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Illustrator'],
    desc: {
      'zh-tw':
        '東海大學資工系楊朝棟教授所主持的實驗室。在東海資工擔任助教時，受楊教授所託，做了 Logo 設計和實驗室網站。實驗室網站目前已更換。',
      en: "The lab run by Professor Chao-Tung Yang of the CSIE department at Tunghai University. While I was a teaching assistant there, he asked me to design the logo and build the lab's website. The site has since been replaced.",
      ja: '東海大学情報工学科・楊朝棟教授の研究室。学科でティーチングアシスタントをしていたとき、楊教授に頼まれてロゴのデザインと研究室サイトを制作した。サイトは現在入れ替わっている。',
    },
  },
  {
    images: ['cthpc2005_web'],
    name: {
      'zh-tw': '第十一屆高效能計算編譯技術研討會',
      en: '11th Workshop on Compiler Techniques for High-Performance Computing',
      ja: '第 11 回 高性能計算コンパイラ技術ワークショップ',
    },
    wing: 'web',
    year: 2005,
    tech: ['HTML', 'CSS', 'Photoshop'],
    desc: {
      'zh-tw': '第十一屆高效能計算編譯技術研討會網站。',
      en: 'The website for the 11th Workshop on Compiler Techniques for High-Performance Computing.',
      ja: '第 11 回 高性能計算コンパイラ技術ワークショップのサイト。',
    },
  },
  {
    images: ['WCGC08'],
    name: {
      'zh-tw': '叢集與格網計算研討會活動',
      en: 'Workshop on Cluster and Grid Computing',
      ja: 'クラスタ・グリッドコンピューティング ワークショップ',
    },
    wing: 'web',
    year: 2008,
    tech: ['HTML', 'CSS', 'Photoshop', 'PHP', 'MySQL'],
    desc: {
      'zh-tw': '研討會活動報名網站。',
      en: 'A registration website for the workshop.',
      ja: 'ワークショップの参加申込サイト。',
    },
  },
  {
    images: ['em'],
    name: {
      'zh-tw': '嵌入式系統應用產學研討會',
      en: 'Embedded Systems Industry–Academia Symposium',
      ja: '組み込みシステム応用 産学シンポジウム',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Photoshop', 'PHP', 'MySQL'],
    desc: {
      'zh-tw': '研討會活動報名網站。',
      en: 'A registration website for the symposium.',
      ja: 'シンポジウムの参加申込サイト。',
    },
  },
  {
    images: ['csie_camp'],
    name: {
      'zh-tw': '暑期高中電腦營',
      en: 'Summer Computer Camp for High Schoolers',
      ja: '高校生向けサマーコンピューターキャンプ',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Photoshop', 'PHP', 'MySQL'],
    desc: {
      'zh-tw': '電腦營報名網站。',
      en: 'A registration website for the camp.',
      ja: 'キャンプの参加申込サイト。',
    },
  },
  {
    images: ['a'],
    name: {
      'zh-tw': '大葉大學財金系股王競賽',
      en: 'DYU Finance Stock-Picking Contest',
      ja: '大葉大学 財務金融学科 株式コンテスト',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Photoshop', 'WordPress', 'PHP', 'MySQL'],
    desc: {
      'zh-tw':
        '活動報名網站。利用 WordPress 架設，套用自己設計的外觀，並根據需求額外撰寫 Plugin 。',
      en: 'An event registration website built on WordPress with a design of my own, plus a custom plugin written to fit the requirements.',
      ja: 'イベントの参加申込サイト。WordPress で構築し、自分でデザインした外観を適用して、要件に合わせてプラグインも書き足した。',
    },
  },
  {
    images: ['wtctxg'],
    name: {
      'zh-tw': '台中世貿',
      en: 'Taichung World Trade Center',
      ja: '台中世界貿易センター',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'JavaScript', 'Flash'],
    desc: {
      'zh-tw': '跟別人合作的案子，負責前端網頁部分。現已經改版。',
      en: 'A collaboration with another developer, where I handled the front-end pages. It has since been redesigned.',
      ja: '他の人と共同で進めた案件で、フロントエンドのページを担当した。現在はリニューアル済み。',
    },
  },
  {
    images: ['food'],
    name: {
      'zh-tw': '飯菜舖子',
      en: 'Fan Cai Pu Zi',
      ja: '飯菜舗子（ファンツァイプーズー）',
    },
    wing: 'web',
    tech: ['Flash', 'ActionScript'],
    desc: {
      'zh-tw': '台中豐原有名的創意料理餐廳。目前已經更換成新的網站。',
      en: 'A well-known creative-cuisine restaurant in Fengyuan, Taichung. It now has a new website.',
      ja: '台中・豊原にある有名な創作料理のレストラン。現在は新しいサイトに替わっている。',
    },
  },
  {
    images: ['widia_tw'],
    name: {
      'zh-tw': '嘉正貿易',
      en: 'Jiazheng Trading',
      ja: '嘉正貿易',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Photoshop'],
    desc: {
      'zh-tw': '同學家中的公司網站，現已不在線上。',
      en: "A website for a classmate's family company. No longer online.",
      ja: '同級生の家の会社のサイト。現在は公開していない。',
    },
  },
  {
    images: ['tda'],
    name: {
      'zh-tw': '台灣揚琴協會',
      en: 'Taiwan Dulcimer Association',
      ja: '台湾揚琴協会',
    },
    wing: 'web',
    tech: ['HTML', 'CSS', 'Photoshop'],
    desc: {
      'zh-tw': '台灣揚琴協會網站，現已不在線上。',
      en: 'The website of the Taiwan Dulcimer Association. No longer online.',
      ja: '台湾揚琴協会のサイト。現在は公開していない。',
    },
  },
  {
    images: ['dotzine', 'dotzine2'],
    name: 'DozZine',
    wing: 'web',
    tech: ['Flash', 'ActionScript'],
    desc: {
      'zh-tw': '跟一群視覺設計的朋友一起合作的專案，現已不在線上。',
      en: 'A project with a group of visual-design friends. No longer online.',
      ja: 'ビジュアルデザイナーの友人たちと一緒に作ったプロジェクト。現在は公開していない。',
    },
  },
  {
    images: ['djebala'],
    name: 'Djebala',
    wing: 'web',
    tech: ['HTML', 'CSS', 'Flash'],
    desc: {
      'zh-tw': '跟一群視覺設計的朋友一起合作的專案，現已不在線上。',
      en: 'A project with a group of visual-design friends. No longer online.',
      ja: 'ビジュアルデザイナーの友人たちと一緒に作ったプロジェクト。現在は公開していない。',
    },
  },

  {
    images: ['wedding'],
    name: { 'zh-tw': '婚紗人物畫', en: 'Wedding Portrait', ja: 'ウェディングの人物画' },
    wing: 'graphics',
    tech: ['Illustrator'],
    desc: {
      'zh-tw': '替學長畫的人物畫。',
      en: 'A portrait I drew for a senior schoolmate.',
      ja: '先輩のために描いた人物画。',
    },
  },
  {
    images: ['csie_intro'],
    name: {
      'zh-tw': '東海資工系簡介手冊',
      en: 'THU CSIE Department Brochure',
      ja: '東海大学 情報工学科の紹介冊子',
    },
    wing: 'graphics',
    tech: ['Illustrator'],
    desc: {
      'zh-tw': '東海資工系簡介手冊印刷品。封面仿歐萊禮書籍的封面風格。',
      en: "The department's printed brochure. The cover imitates the look of O'Reilly books.",
      ja: '学科紹介の印刷物。表紙はオライリーの書籍のスタイルをまねた。',
    },
  },
  {
    images: ['2009_CSIETHU_mug_bus'],
    name: {
      'zh-tw': '東海資工系馬克杯',
      en: 'THU CSIE Mugs',
      ja: '東海大学 情報工学科のマグカップ',
    },
    wing: 'graphics',
    year: 2009,
    tech: ['Illustrator'],
    desc: {
      'zh-tw': '吉祥物票選結果出爐後，設計了四款馬克杯，但因為經費的關係，只印製了三款。',
      en: 'After the mascot vote was settled I designed four mugs, but budget limits meant only three were printed.',
      ja: 'マスコット投票の結果が出たあと、マグカップを 4 種類デザインしたが、予算の都合で印刷されたのは 3 種類だけだった。',
    },
  },
  {
    images: ['RanRan_Bikini3'],
    name: 'RanRan',
    wing: 'graphics',
    tech: ['Poser', 'Photoshop'],
    desc: {
      'zh-tw': '在 Poser 中製作出人物後，輸出至 Photoshop 進行後製。',
      en: 'A character made in Poser, then exported to Photoshop for post-processing.',
      ja: 'Poser でキャラクターを作り、Photoshop に書き出して仕上げた。',
    },
  },
  {
    images: ['NeneKatana'],
    name: 'Nene',
    wing: 'graphics',
    tech: ['Poser', 'Photoshop'],
    desc: {
      'zh-tw': '在 Poser 中製作出人物後，輸出至 Photoshop 進行後製。',
      en: 'A character made in Poser, then exported to Photoshop for post-processing.',
      ja: 'Poser でキャラクターを作り、Photoshop に書き出して仕上げた。',
    },
  },
];

/** 展廳裡的展品：有年份的新到舊在前，沒年份的在後（同年保持原本順序） */
export function worksInWing(wing: WorkWing): Work[] {
  return WORKS.filter((w) => w.wing === wing).sort((a, b) => (b.year ?? -1) - (a.year ?? -1));
}

export const workName = (w: Work, lang: Lang): string =>
  typeof w.name === 'string' ? w.name : w.name[lang];

/** 圖片網址（public/works/<圖>.jpg） */
export const workImage = (name: string): string => `/works/${name}.jpg`;
