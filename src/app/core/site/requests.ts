/**
 * 請島主刪資料的申請（/<語言>/delete-data/），存在 Firestore，只有島主讀得到。
 * 格式見 tools/firestore/firestore.rules 的 goodRequest；島主在信件桌（/zh-tw/mailroom/）處理。
 */
export const REQUEST_KINDS = ['plate', 'ride', 'resident', 'letter', 'other'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** 規則也擋 */
export const NOTE_MAX = 300;
export const CONTACT_MAX = 100;

export interface DataRequest {
  readonly kind: RequestKind;
  /** 牌子上的 3 個字元；不是牌子就空著 */
  readonly initials: string;
  readonly note: string;
  /** 想收到回覆才填 */
  readonly contact: string;
}

/** 島主收到的一份 */
export interface SentRequest extends DataRequest {
  readonly id: string;
  /** 送到的時間（毫秒） */
  readonly at: number;
}

/** 牌子的字元收乾淨：只留英數字、轉大寫 */
export const cleanInitials = (s: string): string =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);

/** 還缺什麼；null 是可以送了 */
export function missing(r: DataRequest): 'initials' | 'note' | null {
  if (r.kind === 'plate') return r.initials.length === 3 ? null : 'initials';
  return r.note.trim() ? null : 'note';
}
