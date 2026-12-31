import type { Lang } from '../i18n/langs';

/**
 * 「使用 Google 帳戶登入」的按鈕（Google Identity Services），長相由 Google 畫。
 * 打開登入那一段才下載 Google 的程式，平常逛島不會連到 Google。
 *
 * GOOGLE_CLIENT_ID 是公開的代號，不是密碼。後台的設定步驟見 tools/firestore/README.md
 */
export const GOOGLE_CLIENT_ID =
  '985998555494-5i4u90j80133hv7ar56avkfa1rbe6gql.apps.googleusercontent.com';

const SCRIPT = 'https://accounts.google.com/gsi/client';
const LOCALE: Readonly<Record<Lang, string>> = { 'zh-tw': 'zh_TW', en: 'en', ja: 'ja' };

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(host: HTMLElement, o: Record<string, string | number>): void;
}

let loading: Promise<GoogleId> | null = null;

function load(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () =>
      resolve((window as unknown as { google: { accounts: { id: GoogleId } } }).google.accounts.id);
    script.onerror = () => reject(new Error('Google 登入載不到'));
    document.head.append(script);
  }).catch((err: unknown) => {
    loading = null; // 下次再試
    throw err;
  });
  return loading;
}

/** 把 Google 的按鈕畫在 host 裡；登入好了把憑證交給 done */
export async function googleButton(
  host: HTMLElement,
  lang: Lang,
  done: (credential: string) => void,
): Promise<void> {
  const id = await load();
  id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => done(r.credential) });
  id.renderButton(host, { shape: 'pill', size: 'large', locale: LOCALE[lang] });
}

/** LINE、Facebook、Instagram 裡面開的網頁，Google 不給登入 */
export const inAppBrowser = (ua = navigator.userAgent): boolean =>
  /\bLine\/|FBAN|FBAV|Instagram/.test(ua);
