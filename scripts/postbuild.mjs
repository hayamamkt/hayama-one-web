// ng build 之後的收尾：Firebase Hosting 找的是根目錄的 404.html。
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './lib/site.mjs';

const dist = join(ROOT, 'dist', 'hayama-one-web', 'browser');
await copyFile(join(dist, '404', 'index.html'), join(dist, '404.html'));
console.log('✔ 404.html 已就位');
