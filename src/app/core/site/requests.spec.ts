import { cleanInitials, type DataRequest, missing } from './requests';

const ask = (o: Partial<DataRequest> = {}): DataRequest => ({
  kind: 'other',
  initials: '',
  note: '',
  contact: '',
  ...o,
});

describe('刪資料的申請', () => {
  it('牌子的字元只留英數字、轉大寫、最多 3 個', () => {
    expect(cleanInitials('y a-m9')).toBe('YAM');
    expect(cleanInitials('葉')).toBe('');
  });

  it('牌子要 3 個字元，其他要寫說明', () => {
    expect(missing(ask({ kind: 'plate', initials: 'YA' }))).toBe('initials');
    expect(missing(ask({ kind: 'plate', initials: 'YAM' }))).toBeNull();
    expect(missing(ask({ note: '  ' }))).toBe('note');
    expect(missing(ask({ note: '身影' }))).toBeNull();
  });
});
