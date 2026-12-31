// 換裝面板的四張大頭照：public/art/ride/riders/<girl|boy|woman|man>.webp
// 還有髮型那一頁的小照片：public/art/ride/hair.webp（照 ITEMS.hair 的順序拼成一大張）
// 用法：node tools/ride-kit/portraits.mjs（在專案根目錄；需要 Playwright 和 Chromium）
// 換了模型、臉、髮型或預設造型（core/site/rider-kit.ts 的 LOOKS）就重拍一次。
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

// Playwright 常常是全域安裝的：用 require 才會照 NODE_PATH 找得到
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = process.cwd();
const RIDERS = ['girl', 'boy', 'woman', 'man'];
const OUT = join(ROOT, 'public/art/ride/riders');

const bundle = await build({
  entryPoints: [join(ROOT, 'tools/ride-kit/portrait-page.ts')],
  bundle: true,
  format: 'esm',
  write: false,
  logLevel: 'warning',
});
const page = `<!doctype html><body style="margin:0"><script type="module">${bundle.outputFiles[0].text}</script>`;

const types = { '.glb': 'model/gltf-binary', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  if (req.url === '/') return res.end(page);
  try {
    const file = join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(join(ROOT, 'public'))) throw new Error('只給 public 裡的檔案');
    res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end();
  }
}).listen(0);
const { port } = server.address();

const browser = await chromium.launch();
const tab = await browser.newPage();
await tab.goto(`http://localhost:${port}/`);
await tab.waitForFunction(() => 'shoot' in window);
await mkdir(OUT, { recursive: true });
for (const id of RIDERS) {
  const url = await tab.evaluate((r) => window.shoot(r), id);
  await writeFile(join(OUT, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${id}.webp`);
}
const hair = await tab.evaluate(() => window.hair());
await writeFile(join(ROOT, 'public/art/ride/hair.webp'), Buffer.from(hair.split(',')[1], 'base64'));
console.log('✓ hair.webp');
await browser.close();
server.close();
