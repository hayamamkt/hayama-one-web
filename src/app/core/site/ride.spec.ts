import {
  canSail,
  challengeValue,
  formatTime,
  HOME_ISLAND,
  isOpenIsland,
  isQuietKey,
  OPEN_SEA,
  parseChallenge,
  parseMode,
  pickIsland,
  RIDE_ISLANDS,
  rideProgress,
  SEA_ISLANDS,
} from './ride';

describe('pickIsland', () => {
  it('不會連續兩次抽到同一座島', () => {
    for (const last of RIDE_ISLANDS) {
      for (const r of [0, 0.3, 0.6, 0.99]) {
        expect(pickIsland(last, () => r, SEA_ISLANDS)).not.toBe(last);
      }
    }
  });

  it('只開一座島：每次都是它', () => {
    for (const last of [null, 'fuji']) expect(pickIsland(last, () => 0.5, ['fuji'])).toBe('fuji');
  });

  it('開放的每座島都抽得到，不會抽到本島', () => {
    const seen = new Set<string>(
      [0, 0.2, 0.4, 0.6, 0.8, 0.99].map((r) => pickIsland(null, () => r, SEA_ISLANDS)),
    );
    expect([...seen].sort()).toEqual([...SEA_ISLANDS].sort());
    expect(seen.has(HOME_ISLAND)).toBe(false);
  });
});

describe('兩種玩法和出海', () => {
  beforeEach(() => localStorage.removeItem('hayama.ride.done'));
  afterEach(() => localStorage.removeItem('hayama.ride.done'));

  it('網址的 mode 只認得逛島和挑戰', () => {
    expect(parseMode('tour')).toBe('tour');
    expect(parseMode('challenge')).toBe('challenge');
    for (const v of [null, '', 'race', 'TOUR']) expect(parseMode(v)).toBeNull();
  });

  it('本島逛島、挑戰都完成過，小帆船才能出海', () => {
    expect(canSail()).toBe(false);
    expect(rideProgress.finish(HOME_ISLAND, 'tour')).toBe(true);
    expect(canSail()).toBe(false);
    expect(rideProgress.finish(HOME_ISLAND, 'tour')).toBe(false); // 第二次不算第一次完成
    expect(rideProgress.finish(HOME_ISLAND, 'challenge')).toBe(true);
    expect(canSail()).toBe(true);
  });

  it('本島隨時去得了；離島開放一座才去得了一座', () => {
    expect(isOpenIsland(HOME_ISLAND)).toBe(true);
    for (const island of SEA_ISLANDS) expect(isOpenIsland(island)).toBe(OPEN_SEA.includes(island));
  });

  it('別的島完成了不算本島', () => {
    rideProgress.finish('fuji', 'tour');
    rideProgress.finish('fuji', 'challenge');
    expect(canSail()).toBe(false);
  });

  it('瀏覽器裡亂掉的紀錄當作沒有', () => {
    localStorage.setItem('hayama.ride.done', '{"home": "tour", "mars": ["tour"]}');
    expect(rideProgress.all()).toEqual({});
    localStorage.setItem('hayama.ride.done', 'not json');
    expect(canSail()).toBe(false);
  });
});

describe('星星挑戰', () => {
  it('時間寫成 分:秒.十分之一秒', () => {
    expect(formatTime(222.5)).toBe('3:42.5');
    expect(formatTime(42.04)).toBe('0:42.0');
    expect(formatTime(59.96)).toBe('1:00.0');
    expect(formatTime(-1)).toBe('0:00.0');
  });

  it('挑戰連結的參數來回轉換', () => {
    expect(challengeValue(222.5)).toBe('2225');
    expect(parseChallenge(challengeValue(222.5))).toBe(222.5);
  });

  it('亂打的參數當作沒有挑戰', () => {
    for (const v of [null, '', 'abc', '-5', '0', '1.5', '999999', '36000']) {
      expect(parseChallenge(v)).toBeNull();
    }
  });
});

describe('isQuietKey', () => {
  it('單按修飾鍵、Tab、功能鍵不算「按了別的鍵」', () => {
    for (const code of [
      'ControlLeft',
      'AltRight',
      'MetaLeft',
      'Tab',
      'CapsLock',
      'F5',
      'F12',
      '',
    ]) {
      expect(isQuietKey(code)).toBe(true);
    }
  });

  it('一般的字母、數字、符號鍵都算（拍照時會問要不要結束）', () => {
    for (const code of ['KeyQ', 'KeyJ', 'Digit1', 'Comma', 'Backspace', 'Escape']) {
      expect(isQuietKey(code)).toBe(false);
    }
  });
});
