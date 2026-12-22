import { TestBed } from '@angular/core/testing';
import { I18n } from './i18n';
import { en } from './dict.en';
import { ja } from './dict.ja';
import { zhTW } from './dict.zh-tw';
import type { Dict } from './dicts';
import { type Lang, LANGS } from './langs';

const DICTS: Record<Lang, Dict> = { 'zh-tw': zhTW, en, ja };

describe('I18n', () => {
  it('一開始就有中文字典，不用等', () => {
    const i18n = TestBed.inject(I18n);
    expect(i18n.lang()).toBe('zh-tw');
    expect(i18n.t()).toBe(zhTW);
  });

  it('切換語言：字典載好才一起換掉語言、字典與 <html lang>', async () => {
    const i18n = TestBed.inject(I18n);
    const switching = i18n.use('ja');
    // 還在載：畫面維持原本的語言，不會變成半套
    expect(i18n.lang()).toBe('zh-tw');
    expect(i18n.t()).toBe(zhTW);
    await switching;
    expect(i18n.lang()).toBe('ja');
    expect(i18n.t()).toEqual(ja);
    expect(document.documentElement.lang).toBe('ja');
  });

  it('先載過的語言，換過去馬上就好', async () => {
    const i18n = TestBed.inject(I18n);
    await i18n.load('en');
    await i18n.use('en');
    expect(i18n.t()).toEqual(en);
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
