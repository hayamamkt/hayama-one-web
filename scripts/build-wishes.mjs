// 許願籤編碼：把原文（repo 外的 JSON）編成 public/wishes/<雜湊>.bin，一張籤一個檔案。
//
//   node scripts/build-wishes.mjs <原文.json>
//
// 原文 JSON：[{ "id": "inspiration", "lines": { "zh-tw": [6 句], "en": [6 句], "ja": [6 句] } }, …]，
// id 要跟 src/app/core/site/wishes.ts 的願望一樣。原文只放在 Claude Doc 和你自己的電腦，
// 不要放進 repo（repo 是公開的）；這個腳本只放編碼的辦法，不含任何籤文。
// 編碼跟 wishes.ts 的 loadFortune 是一對（同一個鹽、AES-GCM）。這是遮住不讓人一眼看到，不是真的保密。
import { webcrypto as crypto } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const SALT = 'hayama-one/dice-plaza/v1';
const LANGS = ['zh-tw', 'en', 'ja'];
const OUT = resolve(import.meta.dirname, '..', 'public', 'wishes');

const source = process.argv[2];
if (!source) {
  console.error('用法：node scripts/build-wishes.mjs <原文.json>');
  process.exit(1);
}

const sha256 = async (text) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

const wishes = JSON.parse(await readFile(source, 'utf8'));
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
let count = 0;
for (const { id, lines } of wishes) {
  for (let band = 0; band < 6; band++) {
    const text = Object.fromEntries(LANGS.map((l) => [l, lines[l]?.[band]]));
    if (LANGS.some((l) => !text[l])) throw new Error(`${id} 第 ${band} 張缺字`);
    const key = await crypto.subtle.importKey(
      'raw',
      await sha256(`${SALT}|key|${id}|${band}`),
      'AES-GCM',
      false,
      ['encrypt'],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(JSON.stringify(text)),
      ),
    );
    const file = hex(await sha256(`${SALT}|name|${id}|${band}`)).slice(0, 24);
    await writeFile(resolve(OUT, `${file}.bin`), Buffer.concat([iv, cipher]));
    count++;
  }
}
console.log(`編好 ${count} 張籤 → public/wishes/`);
