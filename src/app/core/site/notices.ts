import type { Lang } from '../i18n/langs';

/**
 * 公告：島上的告示牌，一兩句話講最近的事（長文放最新消息 content/news/）。
 * 新的往最上面加；id 取一個不會重複的英文短名，換了 id 就會被當成新公告再亮一次 N。
 * 首頁右上角的公告鈕只列最近 NOTICE_LIMIT 則。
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

export const NOTICES: readonly Notice[] = [
  {
    id: 'sail-soon',
    date: '2026-12-14',
    text: {
      'zh-tw': '⛵ 小帆船即將營業！離島還在整理，先牽門口的腳踏車在本島騎一圈吧。',
      en: '⛵ The sailboat opens soon! The other islands are still being tidied up, so take the bike for a spin around the home island first.',
      ja: '⛵ ヨット、まもなく営業！ほかの島は準備中なので、まずは玄関の自転車で本島をひとまわりしてね。',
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
      'zh-tw': '🚲 本島放大四倍！門口的腳踏車借你騎，有「逛島」和「挑戰」兩種玩法。',
      en: '🚲 The home island is four times bigger! Borrow the bike by the door and choose Explore or Challenge.',
      ja: '🚲 本島が4倍に！玄関の自転車で「島めぐり」と「チャレンジ」の2つの遊び方ができます。',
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
  /** 記下這幾則看過了（只留還在清單上的，舊公告的 id 不會越積越多） */
  add(ids: readonly string[]): void {
    const alive = new Set(NOTICES.map((n) => n.id));
    const seen = [...new Set([...this.get(), ...ids])].filter((id) => alive.has(id));
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch {
      // 存不了就算了，頂多下次 N 還亮著
    }
  },
};
