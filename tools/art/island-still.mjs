/**
 * 拍首頁的替代照片：3D 島載不起來、載太久時放的那張，要跟現在的島長得一樣。島的樣子改了就重拍。
 *
 *   npm run build && npx serve dist/hayama-one-web/browser    （或任何靜態伺服器）
 *   node tools/art/island-still.mjs http://localhost:3000
 *
 * 需要 playwright。產出（都要一起提交）：
 * - public/art/island/<天色>-<wide|tall>.webp   橫向、直向各一張
 * - src/app/pages/island/island-still.ts        照片上每棟建築的標籤位置
 */
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(import.meta.dirname, '..', '..');
const base = process.argv[2] ?? 'http://localhost:3000';
/** 寬高比要跟 island.css 的 --ratio 一樣 */
const SHAPES = {
  wide: { width: 1280, height: 800, scale: 1 },
  tall: { width: 500, height: 1000, scale: 1.5 },
};
const SKIES = ['day', 'dusk', 'night', 'dawn'];
/** 載好以後再等一下：碼頭的小舖、吊飾架、出租腳踏車比島晚到，軟體繪圖又慢，等不夠久就拍不到 */
const SETTLE = 40_000;

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const pins = {};
async function shoot(shape, { width, height, scale }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
  });
  const page = await context.newPage();
  for (const sky of SKIES) {
    await page.goto(`${base}/zh-tw/?sky=${sky}&quality=0`);
    await page.waitForSelector('.three.on', { timeout: 120_000 });
    await page.waitForTimeout(SETTLE);
    pins[shape] ??= await page.$$eval('.pins > .pin', (els) =>
      els.map((e) =>
        ['--x', '--y'].map((k) => +parseFloat(e.style.getPropertyValue(k)).toFixed(2)),
      ),
    );
    await page.addStyleTag({
      content:
        '.island > *:not(.three), app-island-3d > *:not(canvas) { display: none !important }',
    });
    const png = await page.screenshot({ timeout: 90_000 });
    const webp = await page.evaluate(
      async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = Object.assign(document.createElement('canvas'), {
          width: img.width,
          height: img.height,
        });
        canvas.getContext('2d').drawImage(img, 0, 0);
        return canvas.toDataURL('image/webp', 0.72).split(',')[1];
      },
      `data:image/png;base64,${png.toString('base64')}`,
    );
    await writeFile(join(ROOT, `public/art/island/${sky}-${shape}.webp`), webp, 'base64');
    console.log(`✔ ${sky}-${shape}`);
  }
  await context.close();
}
// 一張一張拍：兩個視窗一起畫，慢的電腦會拍到逾時
for (const [shape, size] of Object.entries(SHAPES)) await shoot(shape, size);
await browser.close();

// 標籤的順序就是 BUILDINGS 的順序
const source = await readFile(join(ROOT, 'src/app/core/site/island.ts'), 'utf8');
const ids = [...source.matchAll(/\bid: '(\w+)'/g)].map((m) => m[1]);
const table = (shape) =>
  ids.map((id, i) => `    ${id}: { x: ${pins[shape][i][0]}, y: ${pins[shape][i][1]} },`).join('\n');
await writeFile(
  join(ROOT, 'src/app/pages/island/island-still.ts'),
  `import type { BuildingId } from '../../core/site/island';

/** 島的照片上，每棟建築的標籤在哪（相對照片的百分比）。由 tools/art/island-still.mjs 產生，請不要手改 */
export const STILL_PINS: Record<'wide' | 'tall', Record<BuildingId, { x: number; y: number }>> = {
  wide: {
${table('wide')}
  },
  tall: {
${table('tall')}
  },
};
`,
);
console.log('✔ island-still.ts');
