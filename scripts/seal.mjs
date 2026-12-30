// 把一份 JSON 封成 public/<資料夾>/<雜湊>.bin（跟 src/app/core/site/sealed.ts 的 openSealed 是一對）。
//
//   node scripts/seal.mjs <原文.json>
//
// 原文 JSON：{ "dir": "koko", "salt": "…", "items": { "<id>": 任何內容, … } }。
// 原文不要放進 repo（repo 是公開的）；換過原文要整個重編，舊檔會先清掉。
import { webcrypto as crypto } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const source = process.argv[2];
if (!source) {
  console.error('用法：node scripts/seal.mjs <原文.json>');
  process.exit(1);
}
const { dir, salt, items } = JSON.parse(await readFile(source, 'utf8'));
if (!/^[a-z]+$/.test(dir) || !salt) throw new Error('原文要有 dir（小寫英文）和 salt');

const bytes = (text) => new TextEncoder().encode(text);
const sha256 = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(text)));
const OUT = resolve(import.meta.dirname, '..', 'public', dir);
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const [id, content] of Object.entries(items)) {
  const raw = await sha256(`${salt}|key|${id}`);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const text = bytes(JSON.stringify(content));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text));
  const file = Buffer.from(await sha256(`${salt}|name|${id}`)).toString('hex').slice(0, 24);
  await writeFile(resolve(OUT, `${file}.bin`), Buffer.concat([iv, cipher]));
}
console.log(`封好 ${Object.keys(items).length} 份 → public/${dir}/`);
