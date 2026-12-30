// 吊飾的小圖：public/art/ride/charms/<id>.webp（照片書、小舖、秒數牌用）
// 用法：node tools/charms/portraits.mjs（在專案根目錄；需要 Playwright 和 Chromium）
// 換了怪物模型，或 core/site/charms.ts 多了新的吊飾，就重拍一次。
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = process.cwd();
const OUT = join(ROOT, 'public/art/ride/charms');
/** 吊飾 id → 模型（/models/mobs/ 底下的名字，或 /models/ 底下的路徑）、姿勢 */
const POSES = {
  slime: { model: 'slime', turn: -0.25 },
  mimic: { model: 'mimic', turn: -0.35, clip: 'open_loop', at: 0.3 },
  rock: { model: 'rock', turn: -0.3, clip: 'walk', at: 0.2 },
  treant: { model: 'treant', turn: -0.25 },
  dragon: { model: 'sigiroll/dragon', turn: -0.6 },
  crab: { model: 'walker', turn: -0.35 },
};

const bundle = await build({
  entryPoints: [join(ROOT, 'tools/charms/portrait-page.ts')],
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
  const { url, clips } = await tab.evaluate((p) => window.shoot(p), pose);
  await writeFile(join(OUT, `${id}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${id}.webp（動畫：${clips.join('、') || '沒有'}）`);
}
await browser.close();
server.close();
