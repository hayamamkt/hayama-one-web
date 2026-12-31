import { en } from '../../core/i18n/dict.en';
import { ja } from '../../core/i18n/dict.ja';
import { zhTW } from '../../core/i18n/dict.zh-tw';
import { GLYPHS } from './puliu-glyphs';

describe('噗溜的對話泡泡', () => {
  it('三種語言用到的字都有手寫筆畫', () => {
    for (const { island } of [zhTW, en, ja]) {
      for (const c of island.puliu.awake + island.puliu.asleep) expect(GLYPHS).toHaveProperty([c]);
    }
  });
});
