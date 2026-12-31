// 幫「小島成長相簿」拍一張首頁：node tools/island-growth/shoot.mjs <建置好的 browser 資料夾> <輸出.png>
// 例：npm run content && npx ng build --configuration development
//     node tools/island-growth/shoot.mjs dist/hayama-one-web/browser /tmp/island.png
// 需要 playwright（自己全域裝或 npx 皆可）。固定 1280×800、白天、中文，每次拍出來的畫面才能前後對照。
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const noCard = process.argv.includes('--no-card'); // 收起左下角的卡片（新東西剛好在碼頭那邊時用）
const [root, out] = process.argv
  .slice(2)
  .filter((a) => a !== '--no-card')
  .map((p) => resolve(p));
if (!root || !out) throw new Error('用法：shoot.mjs <browser 資料夾> <輸出.png>');

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
};
const server = createServer((req, res) => {
  let file = join(root, decodeURIComponent(req.url.split('?')[0]));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) file = join(root, 'index.csr.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(4311, async () => {
  const browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => localStorage.setItem('hayama.theme', 'light'));
  await page.goto('http://localhost:4311/zh-tw/?quality=0', { waitUntil: 'load' });
  if (noCard) {
    // 整張卡片移出畫面，鏡頭才會回到正中間，跟前面的照片同一個角度
    await page.addStyleTag({
      content: '#building-card { position: fixed !important; top: 100vh !important }',
    });
    await page.evaluate(() => dispatchEvent(new Event('resize')));
  }
  await page.waitForTimeout(40000); // 等島和碼頭的小舖都載入完（軟體繪圖比較慢）
  await page.screenshot({ path: out });
  await browser.close();
  server.close();
});
