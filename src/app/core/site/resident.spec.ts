import { TestBed } from '@angular/core/testing';
import { CharmCase } from './charms';
import { inAppBrowser } from './google-login';
import { lookOf } from './outfit';
import { CHARMS_TO_ASK, parseResident, residentFields, Residents } from './resident';
import { encodeOutfit } from './visitors';

describe('島民證', () => {
  beforeEach(() => localStorage.clear());

  const saved = {
    initials: 'YAM',
    since: '2026-12-24',
    charms: ['crab', 'slime'],
    outfit: encodeOutfit(lookOf('man')),
  };

  it('存進資料庫再讀回來一樣，怪怪的不收', () => {
    const f = residentFields(saved);
    expect(parseResident(f)).toEqual(saved);
    expect(parseResident(residentFields({ ...saved, charms: [] }))?.charms).toEqual([]);
    expect(parseResident({ ...f, initials: { stringValue: 'SEX' } })).toBeNull();
    expect(parseResident({ ...f, since: { stringValue: '昨天' } })).toBeNull();
    expect(parseResident(null)).toBeNull();
  });

  it('換到第 3 個吊飾才問，問過、辦過就不再問', () => {
    const [me, box] = [TestBed.inject(Residents), TestBed.inject(CharmCase)];
    const ids = ['slime', 'rock', 'crab'];
    expect(ids.length).toBe(CHARMS_TO_ASK);
    for (const id of ids) {
      expect(me.shouldAsk()).toBe(false);
      box.collect(id);
    }
    expect(me.shouldAsk()).toBe(true);
    me.askedOnce();
    expect(me.shouldAsk()).toBe(false);
  });

  it('第一次上島的日期留最早的，領的證下次還在', () => {
    const me = TestBed.inject(Residents);
    me.arrive(new Date(2026, 11, 24, 12).getTime());
    me.arrive(null);
    expect(me.since()).toBe('2026-12-24');
    me.issue('YAM');
    TestBed.resetTestingModule();
    const again = TestBed.inject(Residents);
    expect([again.initials(), again.since(), again.linked()]).toEqual(['YAM', '2026-12-24', false]);
  });

  it('認得 LINE、Facebook 裡面的瀏覽器', () => {
    expect(inAppBrowser('Mozilla/5.0 (iPhone) Safari Line/14.1.0')).toBe(true);
    expect(inAppBrowser('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450]')).toBe(true);
    expect(inAppBrowser('Mozilla/5.0 (iPhone) Version/19.0 Safari/604.1')).toBe(false);
  });
});
