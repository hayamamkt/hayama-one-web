// 從 blog.hayama.one 的 RSS 抓新文章，產生「有新文章」預告貼文（content/news/<slug>/index.zh-tw.md）。
// 已經存在的資料夾一律不動，所以手動改過的預告不會被覆蓋。
//
// 保密閘門：還不能公開的關鍵字放在環境變數 HOLD_KEYWORDS（以逗號或換行分隔）
// 或專案根目錄的 .hold-keywords（不進版控）。命中的文章會寫成 draft: true，
// 等人工確認後再改成 false。沒有設定任何關鍵字時一律寫成草稿（寧可不發，不可誤發）。
//
//   npm run sync-blog            # 實際寫入
//   npm run sync-blog -- --dry   # 只列出會做什麼
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { NEWS_DIR, ROOT } from './lib/site.mjs';

const FEED_URL = process.env.BLOG_FEED_URL ?? 'https://blog.hayama.one/index.xml';
const DRY = process.argv.includes('--dry');
const SUMMARY_MAX = 140;

/** 標題或內文出現這些字，就掛上對應的遊戲標籤 */
const GAME_HINTS = [
  { game: 'sigiroll-chronicles', words: ['希戟羅', 'sigiroll'] },
  { game: 'breakout-fever-forever', words: ['breakout', 'fever forever'] },
  {
    game: 'not-in-the-job-description',
    words: ['任命', 'not in the job description', '任務說明沒寫這個'],
  },
];

/** 開發日誌依遊戲分到公布欄的分類；沒對到遊戲的算「島的大小事」 */
const DEVLOG_TAG = {
  'sigiroll-chronicles': 'sigiroll',
  'not-in-the-job-description': 'ninmei',
  'breakout-fever-forever': 'bff',
};

function loadHoldKeywords() {
  const fromEnv = process.env.HOLD_KEYWORDS ?? '';
  const file = join(ROOT, '.hold-keywords');
  const fromFile = existsSync(file) ? readFileSync(file, 'utf8') : '';
  return `${fromEnv}\n${fromFile}`
    .split(/[,\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && !s.startsWith('#'));
}

const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (_, e) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e.toLowerCase()];
    if (named) return named;
    return String.fromCodePoint(
      e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10),
    );
  });
const stripTags = (html) =>
  decode(html.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

/** 從部落格的 HTML 摘出：封面圖、前兩段正文（跳過引言框） */
function extract(html) {
  const cover = html.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
  const withoutQuotes = html.replace(/<blockquote[\s\S]*?<\/blockquote>/g, '');
  const paragraphs = [...withoutQuotes.matchAll(/<p>([\s\S]*?)<\/p>/g)]
    .map((m) => stripTags(m[1]))
    .filter((p) => p.length > 0);
  const teaser = paragraphs.slice(0, 2);
  const first = teaser[0] ?? '';
  const summary = first.length > SUMMARY_MAX ? `${first.slice(0, SUMMARY_MAX)}…` : first;
  return { cover, summary, teaser };
}

const slugOf = (link) => new URL(link).pathname.split('/').filter(Boolean).pop();
const yamlStr = (s) => JSON.stringify(s); // JSON 字串也是合法的 YAML 字串

function toMarkdown(post) {
  const lines = [
    '---',
    `title: ${yamlStr(post.title)}`,
    `date: ${post.date}`,
    `summary: ${yamlStr(post.summary)}`,
    post.cover ? `cover: ${yamlStr(post.cover)}` : null,
    `tags: [${post.tags.map(yamlStr).join(', ')}]`,
    post.game ? `game: ${post.game}` : null,
    `source: ${yamlStr(post.link)}`,
    `draft: ${post.draft}`,
    post.held ? '# 命中保密關鍵字，確認可公開後再把 draft 改成 false' : null,
    '---',
    '',
    ...post.teaser.flatMap((p) => [p, '']),
  ];
  return lines.filter((l) => l !== null).join('\n');
}

async function main() {
  const res = await fetch(FEED_URL);
  if (!res.ok) throw new Error(`抓不到 RSS：${res.status} ${FEED_URL}`);
  const feed = new XMLParser().parse(await res.text());
  const items = [feed.rss.channel.item].flat().filter(Boolean);
  const hold = loadHoldKeywords();
  if (hold.length === 0)
    console.warn('⚠ 沒有設定 HOLD_KEYWORDS / .hold-keywords，新文章一律先存成草稿。');

  let created = 0;
  for (const item of items) {
    const slug = slugOf(item.link);
    const dir = join(NEWS_DIR, slug);
    if (existsSync(dir)) continue;

    const html = String(item.description ?? '');
    const { cover, summary, teaser } = extract(html);
    const title = String(item.title);
    const haystack = `${title}\n${stripTags(html)}`.toLowerCase();
    const held = hold.length === 0 || hold.some((k) => haystack.includes(k));
    const game = GAME_HINTS.find((g) => g.words.some((w) => haystack.includes(w)))?.game ?? null;
    const post = {
      title,
      link: item.link,
      date: new Date(item.pubDate).toISOString(),
      summary,
      cover,
      teaser,
      tags: [title.startsWith('開發日誌') ? DEVLOG_TAG[game] ?? 'island' : 'daily'],
      game,
      draft: held,
      held,
    };

    console.log(`${held ? '⏸ 草稿' : '＋ 新增'} ${slug}${DRY ? '（dry run）' : ''}`);
    if (!DRY) {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'index.zh-tw.md'), toMarkdown(post));
    }
    created++;
  }
  console.log(`✔ 同步完成：${created} 篇新文章`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
