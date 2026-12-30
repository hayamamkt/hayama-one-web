import { Daylight, goldenAt, parseSky } from './daylight';

const at = (h: number, m = 0) => new Date(2026, 11, 30, h, m);

describe('天色', () => {
  it('五點半起各一小時是清晨、傍晚', () => {
    expect(goldenAt(at(5, 29))).toBeNull();
    expect(goldenAt(at(5, 30))).toBe('dawn');
    expect(goldenAt(at(6, 29))).toBe('dawn');
    expect(goldenAt(at(6, 30))).toBeNull();
    expect(goldenAt(at(17, 30))).toBe('dusk');
    expect(goldenAt(at(18, 30))).toBeNull();
  });

  it('網址只認得四種天色', () => {
    expect(parseSky('dusk')).toBe('dusk');
    expect(parseSky('noon')).toBeNull();
    expect(parseSky(null)).toBeNull();
  });

  it('傍晚停在夕陽，過了就天黑；清晨過了就天亮', () => {
    const light = new Daylight();
    light.look(at(12));
    expect(light.hour()).toBe('day');
    light.look(at(17, 40));
    expect(light.hour()).toBe('dusk');
    light.look(at(18, 30));
    expect(light.hour()).toBe('night');
    expect(light.golden()).toBeNull();
    light.look(at(5, 40));
    expect(light.hour()).toBe('dawn');
    light.look(at(7));
    expect(light.hour()).toBe('day');
  });

  it('自己按過就不跟時鐘；按「夕陽」又跟回去', () => {
    const light = new Daylight();
    light.look(at(17, 40));
    light.choose('day');
    light.look(at(17, 50));
    expect(light.hour()).toBe('day');
    light.choose('dusk');
    light.look(at(19));
    expect(light.hour()).toBe('night');
  });

  it('自己選了白天，傍晚到了也不換，但按鈕會出現', () => {
    const light = new Daylight();
    light.choose('day');
    light.look(at(17, 40));
    expect(light.hour()).toBe('day');
    expect(light.golden()).toBe('dusk');
  });
});
