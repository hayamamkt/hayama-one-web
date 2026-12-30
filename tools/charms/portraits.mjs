// 吊飾的小圖：public/art/ride/charms/<id>.webp（照片書、小舖、秒數牌用）
// 用法：node tools/charms/portraits.mjs（在專案根目錄；需要 Playwright 和 Chromium）
// 吊飾造型改了，或 charm-models.ts 的 CHARMS 多了新的怪物，就重拍一次。
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = process.cwd();
const OUT = join(ROOT, 'public/art/ride/charms');

const bundle = await build({
  entryPoints: [join(ROOT, 'tools/charms/portrait-page.ts')],
  bundle: true,
  format: 'esm',
  write: false,
  logLevel: 'warning',
});
const page = `<!doctype html><body style="margin:0"><script type="module">${bundle.outputFiles[0].text}</script>`;
const server = createServer(async (req, res) => {
  if (req.url === '/')
    return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  try {
    res.end(await readFile(join(ROOT, 'public', new URL(req.url, 'http://x').pathname)));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);

const browser = await chromium.launch();
const tab = await browser.newPage();
await tab.goto(`http://localhost:${server.address().port}/`);
await tab.waitForFunction(() => 'shoot' in window);
await mkdir(OUT, { recursive: true });
for (const id of await tab.evaluate(() => window.ids)) {
  const url = await tab.evaluate((i) => window.shoot(i), id);
  await writeFile(join(OUT, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${id}.webp`);
}
await browser.close();
server.close();
