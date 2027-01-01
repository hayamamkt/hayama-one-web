import { describe, expect, it } from 'vitest';
import {
  collected,
  dailyWishes,
  drewToday,
  emptyState,
  loadState,
  recordWish,
  rollD20,
  saveState,
  sparkling,
  today,
} from './wish-store';
import { bandOf, BANDS, WISHES } from './wishes';

describe('許願', () => {
  it('點數分六段，1～20 每個點數剛好落在一段', () => {
    expect(BANDS).toHaveLength(6);
    for (let roll = 1; roll <= 20; roll++) expect(bandOf(roll)).toBeGreaterThanOrEqual(0);
    expect([1, 2, 6, 7, 11, 12, 16, 17, 19, 20].map(bandOf)).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4, 5,
    ]);
  });

  it('20 種願望、不重複', () => {
    expect(WISHES).toHaveLength(20);
    expect(new Set(WISHES.map((w) => w.id)).size).toBe(20);
  });

  it('每天端出 6 個不同的願望，同一天都一樣、隔天會換', () => {
    const a = dailyWishes('2026-12-25').map((w) => w.id);
    expect(new Set(a).size).toBe(6);
    expect(dailyWishes('2026-12-25').map((w) => w.id)).toEqual(a);
    expect(dailyWishes('2026-12-26').map((w) => w.id)).not.toEqual(a);
  });

  it('一天只能許一次；籤收進籤簿，丟到 20 才閃閃發光', () => {
    let s = recordWish(emptyState(), '2026-12-25', 'luck', 12);
    expect(drewToday(s, '2026-12-25')).toBe(true);
    expect(drewToday(s, '2026-12-26')).toBe(false);
    expect(sparkling(s, '2026-12-25')).toBe(false);
    s = recordWish(s, '2026-12-26', 'luck', 20);
    expect(sparkling(s, '2026-12-26')).toBe(true);
    expect(sparkling(s, '2026-12-27')).toBe(false);
    expect(s.book['luck']).toEqual([3, 5]);
    expect(collected(s)).toBe(2);
    // 同一張籤抽到兩次不重複算
    expect(collected(recordWish(s, '2026-12-27', 'luck', 13))).toBe(2);
  });

  it('紀錄存得進去、讀得回來；壞掉的紀錄當作沒有', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    const s = recordWish(emptyState(), '2026-12-25', 'peace', 1);
    saveState(s, storage);
    expect(loadState(storage)).toEqual(s);
    mem.set([...mem.keys()][0]!, '{壞掉');
    expect(loadState(storage)).toEqual(emptyState());
  });

  it('摳摳的帳本：丟一次記一顆；以前沒記帳的，用籤簿的張數當起點', () => {
    const s = recordWish(emptyState(), '2026-12-25', 'peace', 1);
    expect(recordWish(s, '2026-12-26', 'peace', 1).dice).toBe(2);
    const old = { ...s, book: { peace: [0, 2], luck: [3] }, dice: undefined };
    expect(loadState({ getItem: () => JSON.stringify(old) }).dice).toBe(3);
  });

  it('日期是本地的 YYYY-MM-DD；骰子在 1～20', () => {
    expect(today(new Date(2026, 11, 5))).toBe('2026-12-05');
    expect(rollD20(() => 0)).toBe(1);
    expect(rollD20(() => 0.9999)).toBe(20);
  });
});
