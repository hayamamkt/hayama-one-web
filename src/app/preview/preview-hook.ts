/** 只給預覽：逛逛選單（preview-menu.ts）借這裡叫騎車頁帶路。不要進正式版 */
export const PLACES = [
  'shop',
  'mailbox',
  'plaza',
  'crab',
  'tower',
  'bones',
  'rock',
  'cave',
] as const;
export type PreviewPlace = (typeof PLACES)[number];

export const previewHook: {
  /** 車子搬到那裡；那樣東西還沒載好就回傳 false */
  go: ((to: PreviewPlace) => boolean) | null;
  /** 跳過換裝和出發前的說明 */
  skipIntro: (() => void) | null;
} = { go: null, skipIntro: null };
