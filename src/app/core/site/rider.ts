/**
 * 試別的騎士：網址加 ?rider=<名字>，騎車頁就讀 /models/ride/riders/<名字>.glb 當騎士。
 * 給預覽一個一個試風格用（例如葉山另一個遊戲裡的角色），沒加參數一切照舊。
 * 模型的條件見 tools/riders/README.md
 */
export const RIDER_PARAM = 'rider';

/** 網址上的騎士名字 → 模型網址；名字只收小寫英數和 -，不會讀到別的網站 */
export function riderUrl(param: string | null): string | null {
  return param && /^[a-z0-9-]{1,32}$/.test(param) ? `/models/ride/riders/${param}.glb` : null;
}
