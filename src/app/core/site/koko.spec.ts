import { CHARMS } from './charms';
import { chat, clockTopic, greeting, hear, nextSay, pickNext, sayOf, talkedOut } from './koko';
import { GOT, KOKO } from './koko-lines';

const at = (hour: number) => new Date(2026, 11, 31, hour);

describe('摳摳的台詞', () => {
  it('三種語言的句數一樣多，沒有空的', () => {
    for (const lines of [...Object.values(KOKO), ...Object.values(GOT)]) {
      const n = lines['zh-tw'].length;
      expect(n).toBeGreaterThan(0);
      expect([lines.en.length, lines.ja.length]).toEqual([n, n]);
      expect([...lines['zh-tw'], ...lines.en, ...lines.ja].every(Boolean)).toBe(true);
    }
  });

  it('每一種吊飾都有自己的話', () => {
    for (const c of CHARMS) expect(sayOf(nextSay([`got_${c.id}`], []), 'zh-tw')).not.toBe('');
  });

  it('同一題一直問，沒聽過的先講，之後也不會連講兩次一樣的', () => {
    let heard: string[] = [];
    const said: string[] = [];
    for (let i = 0; i < 40; i++) {
      const key = nextSay(['why'], heard);
      said.push(key);
      heard = hear(heard, key);
    }
    const n = KOKO.why['zh-tw'].length;
    expect(new Set(said.slice(0, n)).size).toBe(n);
    expect(said.every((k, i) => k !== said[i + 1])).toBe(true);
  });

  it('只有一句可以講也講得出來', () => {
    expect(pickNext(['a.0'], ['a.0'])).toBe('a.0');
  });

  it('時間不一樣，講的話不一樣', () => {
    expect([5, 11, 17, 21, 3].map((h) => clockTopic(at(h)))).toEqual([
      'morning',
      'noon',
      'evening',
      'late',
      'late',
    ]);
  });

  it('第一次來先說歡迎，之後跟這段時間的話輪流', () => {
    expect(greeting([], at(9))).toBe('enter');
    expect(greeting(['enter.0'], at(9))).toBe('morning');
    expect(greeting(['enter.0', 'morning.0'], at(9))).toBe('enter');
    expect(greeting(['enter.0', 'morning.0'], at(22))).toBe('late');
    expect(greeting(['enter.0', 'morning.0'], at(9), 'empty')).toBe('empty');
  });

  it('後來加的台詞穿插著講，不會拖太久才聊完', () => {
    let heard: string[] = [];
    let taps = 0;
    while (!talkedOut(heard)) heard = hear(heard, chat(heard, ++taps, at(14)));
    expect(taps).toBeLessThan(27);
    expect(heard.some((k) => k.startsWith('noon.'))).toBe(true);
  });
});
