import { TestBed } from '@angular/core/testing';
import { I18n } from './i18n';
import { DICTS } from './dicts';
import { LANGS } from './langs';

describe('I18n', () => {
  it('切換語言時同步更新字典與 <html lang>', () => {
    const i18n = TestBed.inject(I18n);
    i18n.use('ja');
    expect(i18n.t()).toBe(DICTS.ja);
    expect(document.documentElement.lang).toBe('ja');
  });

  it('日期用台北時區顯示', () => {
    const i18n = TestBed.inject(I18n);
    // UTC 12/08 16:30 在台北已經是 12/09
    expect(i18n.formatDate('2026-12-08T16:30:00Z')).toBe('2026.12.09');
  });

  it('每個語言的島上建築都有名稱', () => {
    for (const lang of LANGS) {
      for (const b of Object.values(DICTS[lang].island.buildings)) expect(b.label).not.toBe('');
    }
  });
});
