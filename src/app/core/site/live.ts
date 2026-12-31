/** Firebase 專案；正式網站以外（預覽、自己的電腦）的資料都另外放，不會混進正式的島 */
export const PROJECT = 'hayama-one-alt';
const LIVE = ['hayama.one', 'www.hayama.one', `${PROJECT}.web.app`, `${PROJECT}.firebaseapp.com`];

/** 正式網站（資料是真的）還是預覽、自己的電腦 */
export const isLive = (): boolean => LIVE.includes(location.hostname);
