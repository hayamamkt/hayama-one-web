// 用 Claude 把新聞預告從繁體中文翻成英文、日文草稿。
// 只處理「還沒有該語言檔案」的文章；產出的檔案標成 translation: machine，網頁上會顯示「AI 草稿」提示。
// 人工校過之後，把 translation 改成 human 即可。
//
//   ANTHROPIC_API_KEY=... npm run translate
//   npm run translate -- --dry        # 只列出要翻的文章
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import matter from 'gray-matter';
import { LANGS, NEWS_DIR, SOURCE_LANG } from './lib/site.mjs';

const MODEL = 'claude-opus-5-5';
const DRY = process.argv.includes('--dry');
const TARGETS = LANGS.filter((l) => l !== SOURCE_LANG);
const LANGUAGE_NAMES = { en: 'English', ja: 'Japanese' };

/** 固定詞彙：遊戲名稱、怪物名稱要跟網站其他地方一致 */
const GLOSSARY = `
- 希戟羅戰記 → en: Sigiroll Chronicles / ja: シギロール戦記
- 任務說明沒寫這個，這份工作要了我的命（任命）→ en: Not in the Job Description / ja: 任務説明に書いてない、この仕事は命がけ
- 葉山的部屋 → en: Hayama's Room / ja: 葉山の部屋
- 開發日誌 → en: Devlog / ja: 開発日誌
- Monsters (en / ja): 稻草人 Scarecrow / かかし, 樹精 Treant / トレント, 石怪 Golem / ゴーレム, 炸彈怪 Bomber / ボム,
  寶箱怪 Mimic / ミミック, 小刺蝟 Little Hedgehog / こハリネズミ, 大刺蝟 Big Hedgehog / おおハリネズミ,
  刺蝟王 Hedgehog King / ハリネズミの王, 哥布林 Goblin / ゴブリン, 骯髒哥布林 Grimy Goblin / 汚れたゴブリン,
  史萊姆 Slime / スライム, 史萊姆王 Slime King / スライムの王, 骷髏士兵 Skeleton Soldier / ガイコツ兵, 石像鬼 Gargoyle / ガーゴイル
`.trim();

const SYSTEM = `You translate short game-dev blog teasers written in Traditional Chinese (Taiwan) by an indie developer named Hayama.
Keep the casual, playful first-person voice. Keep it concise and natural for native readers; do not add or drop information.
Keep Markdown formatting, links, emoji and product names as they are. Use this glossary:
${GLOSSARY}

Reply with exactly three sections and nothing else:
<title>translated title</title>
<summary>translated one-line summary</summary>
<body>
translated Markdown body
</body>`;

const client = new Anthropic();

async function translate(source, lang) {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    // 被安全分類器擋下時，伺服器自動改用建議的模型重跑
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: `Translate into ${LANGUAGE_NAMES[lang]}.\n\n<title>${source.data.title}</title>\n<summary>${source.data.summary ?? ''}</summary>\n<body>\n${source.content.trim()}\n</body>`,
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('模型拒絕翻譯這篇');
  if (response.stop_reason === 'max_tokens') throw new Error('輸出被截斷');
  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  const pick = (tag) => text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1].trim();
  const [title, summary, body] = [pick('title'), pick('summary'), pick('body')];
  if (!title || !body) throw new Error(`回覆格式不對：${text.slice(0, 200)}`);
  return { title, summary: summary ?? '', body };
}

async function main() {
  if (!existsSync(NEWS_DIR)) return;
  const slugs = (await readdir(NEWS_DIR, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  let done = 0;
  let failed = 0;
  for (const slug of slugs) {
    const dir = join(NEWS_DIR, slug);
    const source = matter(await readFile(join(dir, `index.${SOURCE_LANG}.md`), 'utf8'));
    // 草稿（包含被保密關鍵字擋下的）一律不送出去翻譯
    if (source.data.draft) continue;
    for (const lang of TARGETS) {
      const target = join(dir, `index.${lang}.md`);
      if (existsSync(target)) continue;
      console.log(`→ ${slug} (${lang})${DRY ? '（dry run）' : ''}`);
      if (DRY) continue;
      try {
        const t = await translate(source, lang);
        const data = {
          title: t.title,
          date: source.data.date,
          summary: t.summary,
          translation: 'machine',
        };
        await writeFile(target, matter.stringify(`\n${t.body}\n`, data));
        done++;
      } catch (err) {
        failed++;
        console.error(`✘ ${slug} (${lang})：${err instanceof Error ? err.message : err}`);
      }
    }
  }
  console.log(`✔ 翻譯完成：${done} 篇${failed ? `，失敗 ${failed} 篇` : ''}`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
