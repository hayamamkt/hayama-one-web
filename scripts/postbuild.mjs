// ng build 之後的收尾。
import { copyFile, glob, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './lib/site.mjs';
import { hoistShareTags } from './lib/share-tags.mjs';

const dist = join(ROOT, 'dist', 'hayama-one-web', 'browser');

// 分享標籤搬到 <head> 最前面：內嵌的字型樣式有 800 KB，排在它後面，LINE 這類 App 可能讀不到
let hoisted = 0;
for await (const file of glob('**/*.html', { cwd: dist })) {
  const path = join(dist, file);
  const html = await readFile(path, 'utf8');
  const next = hoistShareTags(html);
  if (next === html) continue;
  await writeFile(path, next);
  hoisted++;
}
console.log(`✔ ${hoisted} 頁的分享標籤搬到最前面`);

// Firebase Hosting 找的是根目錄的 404.html
await copyFile(join(dist, '404', 'index.html'), join(dist, '404.html'));
console.log('✔ 404.html 已就位');
