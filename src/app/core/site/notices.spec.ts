import { latestNotices, type Notice, NOTICES, noticeDate, seenNotices } from './notices';

const notice = (id: string, date: string): Notice => ({
  id,
  date,
  text: { 'zh-tw': id, en: id, ja: id },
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

  it('看過的記在瀏覽器；已經不在清單上的 id 不留', () => {
    expect(seenNotices.get()).toEqual([]);
    seenNotices.add([NOTICES[0].id, 'gone-long-ago']);
    expect(seenNotices.get()).toEqual([NOTICES[0].id]);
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
