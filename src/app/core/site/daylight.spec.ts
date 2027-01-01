import { Daylight, goldenAt, HOURS, parseSky } from './daylight';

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
    light.look(at(5, 40));
    expect(light.hour()).toBe('dawn');
    light.look(at(7));
    expect(light.hour()).toBe('day');
  });

  it('按過就停在那裡，不跟時鐘', () => {
    for (const hour of HOURS) {
      const light = new Daylight();
      light.look(at(17, 40));
      light.choose(hour);
      light.look(at(19));
      light.look(at(5, 40));
      expect(light.hour()).toBe(hour);
    }
  });

  it('網址指定的天色進來就是那樣，之後還是可以按', () => {
    const light = new Daylight();
    light.start('?sky=dawn');
    expect(light.hour()).toBe('dawn');
    light.choose('dusk');
    expect(light.hour()).toBe('dusk');
  });
});
