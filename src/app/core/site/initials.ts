/**
 * 秒數牌上的名字：像街機那樣 3 個英文字母或數字。
 * 擋掉的組合要跟資料庫規則（tools/firestore/firestore.rules 的 goodInitials）一樣，initials.spec.ts 會比對；
 * 改了這裡，規則也要改，並到 Firebase 後台重新發布。
 */
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// prettier-ignore
export const BLOCKED: readonly string[] = [
  'ASS', 'A55', 'AS5', 'A5S', 'CUM', 'COK', 'C0K', 'COC', 'C0C', 'CNT', 'CLT', 'DIK', 'D1K', 'DIC', 'D1C',
  'FAG', 'FA6', 'F4G', 'FAP', 'FUC', 'FUK', 'FUQ', 'FCK', 'FKU', 'FKK', 'FUX', 'GAY', 'GOK', 'JAP', 'JEW',
  'JIZ', 'KKK', 'KKE', 'KYS', 'NGA', 'NGR', 'NIG', 'N1G', 'NI6', 'NIP', 'NAZ', 'PIS', 'P15', 'PUS', 'PNS',
  'SEX', 'S3X', '5EX', '53X', 'SHT', 'SLT', 'SS1', 'TIT', 'T1T', 'TWT', 'VAG', 'WTF', 'XXX', 'CAO', 'GAN',
  'CNM', 'NMB', 'TMD', 'NMS', '88X', 'H8U', 'DIE', 'RAP', 'PDO', 'WOP', 'GUK', 'CHN', 'ISI', 'KIL', 'KLL',
];

export const DEFAULT_INITIALS = 'AAA';

export const isInitials = (s: unknown): s is string =>
  typeof s === 'string' && /^[A-Z0-9]{3}$/.test(s);

/** 可以掛出去的名字 */
export const isFineInitials = (s: unknown): s is string => isInitials(s) && !BLOCKED.includes(s);

/** 第 i 個字元往上（1）或往下（-1）轉一格，像街機那樣繞一圈 */
export function spin(initials: string, i: number, step: 1 | -1): string {
  const at = LETTERS.indexOf(initials[i]!);
  const next = LETTERS[(at + step + LETTERS.length) % LETTERS.length]!;
  return initials.slice(0, i) + next + initials.slice(i + 1);
}
