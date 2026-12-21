import type { NewsSummary } from '../content/news';
import {
  latestNotices,
  type Notice,
  NOTICES,
  noticeDate,
  noticeEntries,
  seenNotices,
  taipeiDate,
} from './notices';

const notice = (id: string, date: string, link?: string[]): Notice => ({
  id,
  date,
  text: { 'zh-tw': id, en: id, ja: id },
  link,
});

const post = (slug: string, date: string): NewsSummary => ({
  slug,
  lang: 'zh-tw',
  title: `標題 ${slug}`,
  date,
  summary: '',
  cover: null,
  tags: ['island'],
  game: null,
  sourceUrl: null,
  translation: 'original',
  contentLang: 'zh-tw',
});

describe('公告', () => {
  beforeEach(() => localStorage.removeItem('hayama.notices.seen'));
  afterEach(() => localStorage.removeItem('hayama.notices.seen'));

  it('只列最近五則：日期新到舊，同一天照清單順序', () => {
    const list = [
      notice('a', '2026-12-01'),
      notice('b', '2026-12-14'),
      notice('c', '2026-12-14'),
      notice('d', '2026-12-10'),
      notice('e', '2026-11-30'),
      notice('f', '2026-12-12'),
    ];
    expect(latestNotices(list).map((n) => n.id)).toEqual(['b', 'c', 'f', 'd', 'a']);
  });

  it('每則公告的 id 不重複、日期是 YYYY-MM-DD、三種語言都有寫', () => {
    expect(new Set(NOTICES.map((n) => n.id)).size).toBe(NOTICES.length);
    for (const n of NOTICES) {
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const text of Object.values(n.text)) expect(text.trim()).not.toBe('');
    }
  });

  it('日期寫成 2026.12.14', () => {
    expect(noticeDate('2026-12-14')).toBe('2026.12.14');
  });

  it('台北時間的日期：晚上十點以後（UTC）就是隔天', () => {
    expect(taipeiDate('2026-12-16T10:09:00.000Z')).toBe('2026-12-16');
    expect(taipeiDate('2026-12-16T18:30:00.000Z')).toBe('2026-12-17');
  });

  it('最新消息的新文章自動變成一則公告，跟手寫的一起照日期排', () => {
    const manual = [notice('bike', '2026-12-14'), notice('old', '2026-12-01')];
    const entries = noticeEntries('zh-tw', [post('new', '2026-12-16T10:00:00Z')], manual);
    expect(entries.map((e) => e.id)).toEqual(['news:new', 'bike', 'old']);
    expect(entries[0]).toEqual({
      id: 'news:new',
      date: '2026-12-16',
      text: '📰 標題 new',
      link: ['news', 'new'],
    });
  });

  it('手寫公告已經連過去的文章不重複列；同一天手寫的排前面；最多五則', () => {
    const manual = [notice('intro', '2026-12-16', ['news', 'a']), notice('x', '2026-12-10')];
    const news = ['a', 'b', 'c', 'd', 'e'].map((slug) => post(slug, '2026-12-16T05:00:00Z'));
    expect(noticeEntries('zh-tw', news, manual).map((e) => e.id)).toEqual([
      'intro',
      'news:b',
      'news:c',
      'news:d',
      'news:e',
    ]);
  });

  it('看過的記在瀏覽器；已經不在清單上的 id 不留', () => {
    expect(seenNotices.get()).toEqual([]);
    localStorage.setItem('hayama.notices.seen', '["gone-long-ago"]');
    seenNotices.add([NOTICES[0].id, 'news:fresh']);
    expect(seenNotices.get()).toEqual([NOTICES[0].id, 'news:fresh']);
    seenNotices.add([NOTICES[0].id]);
    expect(seenNotices.get()).toEqual([NOTICES[0].id]);
  });

  it('瀏覽器裡亂掉的紀錄當作都沒看過', () => {
    localStorage.setItem('hayama.notices.seen', '{"oops": 1}');
    expect(seenNotices.get()).toEqual([]);
    localStorage.setItem('hayama.notices.seen', 'not json');
    expect(seenNotices.get()).toEqual([]);
  });
});
