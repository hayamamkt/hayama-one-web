// @ts-expect-error 規則檔當純文字讀進來，沒有型別
import rules from '../../../../tools/firestore/firestore.rules' with { loader: 'text' };
import { LANGS } from '../i18n/langs';
import { DEED_LETTERS, letterById, LETTERS, PHRASES, sentenceOf, WET_REPLY } from './letters';
import {
  BLANKS,
  DEEDS,
  deliveries,
  EVERY,
  FIRST_LETTER,
  letterOf,
  mailDay,
  mailOn,
  type MailState,
  NAME_MAX,
  parseMail,
  POSTED,
  REPLY,
  tidyName,
} from './mailbox';

const D0 = mailDay(FIRST_LETTER);
const empty: MailState = { deeds: {}, read: [], sent: null };
const keys = (day: number, s: Partial<MailState> = {}) =>
  mailOn(day, { ...empty, ...s }).map((m) => m.key);

describe('怪物的信', () => {
  it('台北時間換日，三天換一封，輪完從頭來', () => {
    expect(mailDay(FIRST_LETTER - 1)).toBe(D0 - 1);
    expect(letterOf(D0)).toEqual({ index: 0, day: D0 });
    expect(letterOf(D0 + 2)).toEqual({ index: 0, day: D0 });
    expect(letterOf(D0 + 3)).toEqual({ index: 1, day: D0 + 3 });
    expect(letterOf(D0 + EVERY * LETTERS.length).index).toBe(0);
    expect(letterOf(D0 - 1).index).toBe(LETTERS.length - 1);
  });

  it('看過的留著，沒看到就錯過了', () => {
    const [a, b, c] = LETTERS.map((l) => l.id);
    expect(keys(D0 + 6)).toEqual([c]);
    expect(keys(D0 + 6, { read: [a!] })).toEqual([c, a]);
    expect(keys(D0 + 6, { read: [a!, b!, c!] })).toEqual([c, b, a]);
  });

  it('專屬的信隔天才到，一天最多一封', () => {
    const deeds = { crab: D0 + 1, rock: D0, king: D0 };
    expect(deliveries(deeds)).toEqual([
      { deed: 'rock', day: D0 + 1 },
      { deed: 'king', day: D0 + 2 },
      { deed: 'crab', day: D0 + 3 },
    ]);
    expect(keys(D0, { deeds })).not.toContain('deed-rock');
    expect(keys(D0 + 1, { deeds })[0]).toBe('deed-rock');
    expect(keys(D0 + 1, { deeds })).not.toContain('deed-king');
  });

  it('寄出去馬上收到回信，下次再寄是新的一封', () => {
    const sent = { name: '小明', where: 0, saw: 0, felt: 0, day: D0 };
    expect(keys(D0, { sent, read: [LETTERS[0]!.id] })[0]).toBe(`reply-${D0}`);
    const again = mailOn(D0 + 1, {
      ...empty,
      sent: { ...sent, day: D0 + 1 },
      read: [`reply-${D0}`],
    });
    expect(again.find((m) => m.id === REPLY)?.unread).toBe(true);
  });

  it('id 不重複，三種語言都有寫，糊掉的字頭尾成對', () => {
    const all = [...LETTERS, ...Object.values(DEED_LETTERS), WET_REPLY];
    expect(LETTERS.map((l) => l.id)).toEqual(POSTED);
    for (const d of DEEDS) expect(letterById(`deed-${d}`)).toBe(DEED_LETTERS[d]);
    expect(letterById(REPLY)).toBe(WET_REPLY);
    expect(new Set(all.map((l) => l.id)).size).toBe(all.length);
    for (const l of all)
      for (const lang of LANGS) {
        expect(l.body[lang].length).toBeGreaterThan(5);
        for (const line of l.body[lang].split('\n')) expect(line.split('~').length % 2).toBe(1);
      }
  });
});

describe('寄給島主的信', () => {
  it('名字收乾淨', () => {
    expect(tidyName('  小明 ')).toBe('小明');
    expect(tidyName('<b>\n')).toBe('b');
    expect(tidyName('🐸'.repeat(20))).toBe('🐸'.repeat(NAME_MAX));
    expect(tidyName(' \t ')).toBe('');
  });

  it('拼成一句，認不得的號碼是問號', () => {
    expect(sentenceOf({ where: 0, saw: 0, felt: 0 })).toBe('我在碼頭看到一群噗溜，覺得很開心。');
    expect(sentenceOf({ where: 31, saw: 0, felt: 0 })).toContain('我在？看到');
  });

  it('資料庫規則跟這裡一樣', () => {
    expect(rules).toContain('(request.time.toMillis() + 28800000) / 86400000');
    expect(rules).toContain(`<>]{1,${NAME_MAX}}$`);
    for (const b of BLANKS) expect(PHRASES[b].length).toBeLessThanOrEqual(32);
  });

  it('瀏覽器裡的紀錄壞了就當作沒有', () => {
    expect(parseMail(null)).toEqual(empty);
    expect(parseMail({ deeds: { rock: 'x', boo: 1 }, read: [1, 'a'], sent: { name: 1 } })).toEqual({
      ...empty,
      read: ['a'],
    });
  });
});
