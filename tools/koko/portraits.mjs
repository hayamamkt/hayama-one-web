// 摳摳的大頭照：public/art/ride/koko/<表情>.webp（小舖的面板用）
// 用法：node tools/koko/portraits.mjs（在專案根目錄；需要 Playwright 和 Chromium）
// 摳摳的模型（public/models/mobs/koko.glb）改了就重拍一次。
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = process.cwd();
const OUT = join(ROOT, 'public/art/ride/koko');
/** 表情 → 哪個動作的第幾秒、轉幾弧度 */
const POSES = {
  smile: { clip: 'idle', at: 0.2, turn: -0.15 },
  talk: { clip: 'talk', at: 0.35, turn: -0.15 },
  happy: { clip: 'give', at: 2.4, turn: -0.15 },
  back: { clip: 'idle', at: 0.2, turn: Math.PI - 0.3 },
};

const bundle = await build({
  entryPoints: [join(ROOT, 'tools/koko/portrait-page.ts')],
  bundle: true,
  format: 'esm',
  write: false,
  logLevel: 'warning',
});
const page = `<!doctype html><body style="margin:0"><script type="module">${bundle.outputFiles[0].text}</script>`;
const server = createServer(async (req, res) => {
  if (req.url === '/') return res.end(page);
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
for (const [id, pose] of Object.entries(POSES)) {
  const url = await tab.evaluate((p) => window.shoot(p), pose);
  await writeFile(join(OUT, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${id}.webp`);
}
await browser.close();
server.close();
