// 把 content/ 底下的 Markdown 轉成網站用的 JSON、RSS 與 sitemap。
// 產物都在 .generated/（不進版控），ng build 會把 .generated/public 當成靜態資產。
//
//   content/news/<slug>/index.zh-tw.md   ← 原文（必備）
//   content/news/<slug>/index.en.md      ← 翻譯（選填，缺了就退回原文並標示）
//   content/news/<slug>/cover.jpg        ← 同資料夾的圖片會一起複製
//
// 規則：draft: true 不發布；date 在未來的文章先藏起來，等每日排程重建時才出現。
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import {
  GENERATED_DIR,
  GENERATED_PUBLIC,
  LANGS,
  LANG_META,
  NEWS_DIR,
  ORIGIN,
  SOURCE_LANG,
  STATIC_PAGES,
  pageUrl,
} from './lib/site.mjs';

const now = new Date();

async function readEntry(dir, slug, lang) {
  const file = join(dir, `index.${lang}.md`);
  if (!existsSync(file)) return null;
  const { data, content } = matter(await readFile(file, 'utf8'));
  for (const key of ['title', 'date']) {
    if (!data[key]) throw new Error(`${file}: 缺少 frontmatter「${key}」`);
  }
  return { data, body: content.trim() };
}

/** 封面可以是同資料夾的檔名，也可以是完整網址 */
function resolveCover(slug, cover) {
  if (!cover) return null;
  return /^https?:\/\//.test(cover) ? cover : `/content/news/${slug}/${cover}`;
}

function toItem(slug, lang, entry, source) {
  const d = entry.data;
  return {
    slug,
    lang,
    title: String(d.title),
    date: new Date(d.date).toISOString(),
    summary: String(d.summary ?? ''),
    cover: resolveCover(slug, d.cover ?? source.data.cover),
    tags: d.tags ?? source.data.tags ?? [],
    game: d.game ?? source.data.game ?? null,
    sourceUrl: d.source ?? source.data.source ?? null,
    // translation：original = 原文、machine = AI 草稿、human = 人工校過、missing = 沒有翻譯（顯示原文）
    translation: lang === SOURCE_LANG ? 'original' : (d.translation ?? 'machine'),
    contentLang: lang,
  };
}

async function loadNews() {
  if (!existsSync(NEWS_DIR)) return [];
  const slugs = (await readdir(NEWS_DIR, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  const posts = [];
  for (const slug of slugs) {
    const dir = join(NEWS_DIR, slug);
    const source = await readEntry(dir, slug, SOURCE_LANG);
    if (!source) throw new Error(`${dir}: 缺少原文 index.${SOURCE_LANG}.md`);
    if (source.data.draft || new Date(source.data.date) > now) continue;
    const byLang = {};
    for (const lang of LANGS) {
      const entry = (await readEntry(dir, slug, lang)) ?? null;
      if (entry && !entry.data.draft) {
        byLang[lang] = {
          ...toItem(slug, lang, entry, source),
          html: await marked.parse(entry.body),
        };
      } else {
        byLang[lang] = {
          ...toItem(slug, lang, source, source),
          lang,
          translation: lang === SOURCE_LANG ? 'original' : 'missing',
          contentLang: SOURCE_LANG,
          html: await marked.parse(source.body),
        };
      }
    }
    posts.push({ slug, dir, byLang });
  }
  return posts.sort((a, b) => b.byLang[SOURCE_LANG].date.localeCompare(a.byLang[SOURCE_LANG].date));
}

const xml = (s) =>
  String(s).replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c],
  );

function rss(lang, items) {
  const meta = LANG_META[lang];
  const entries = items.slice(0, 30).map((p) => {
    const link = pageUrl(lang, `news/${p.slug}`);
    return `    <item>
      <title>${xml(p.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${new Date(p.date).toUTCString()}</pubDate>
      <description>${xml(p.summary)}</description>
    </item>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(meta.feedTitle)}</title>
    <link>${pageUrl(lang, '')}</link>
    <atom:link href="${ORIGIN}/${lang}/index.xml" rel="self" type="application/rss+xml"/>
    <description>${xml(meta.feedTitle)}</description>
    <language>${meta.htmlLang}</language>
${entries.join('\n')}
  </channel>
</rss>
`;
}

function sitemap(paths) {
  const urls = paths.map((path) => {
    const alternates = LANGS.map(
      (l) =>
        `    <xhtml:link rel="alternate" hreflang="${LANG_META[l].htmlLang}" href="${pageUrl(l, path)}"/>`,
    ).join('\n');
    return LANGS.map(
      (lang) => `  <url>\n    <loc>${pageUrl(lang, path)}</loc>\n${alternates}\n  </url>`,
    ).join('\n');
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

async function write(path, data) {
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, typeof data === 'string' ? data : JSON.stringify(data));
}

async function main() {
  await rm(GENERATED_DIR, { recursive: true, force: true });
  const posts = await loadNews();
  const out = join(GENERATED_PUBLIC, 'content', 'news');

  for (const lang of LANGS) {
    const list = posts.map((p) => {
      const { html, ...summary } = p.byLang[lang];
      return summary;
    });
    await write(join(out, `index.${lang}.json`), list);
    await write(join(GENERATED_PUBLIC, lang, 'index.xml'), rss(lang, list));
    for (const p of posts) await write(join(out, `${p.slug}.${lang}.json`), p.byLang[lang]);
  }

  // 圖片等附件原樣複製（Markdown 檔不複製）
  for (const p of posts) {
    await cp(p.dir, join(out, p.slug), { recursive: true, filter: (src) => !src.endsWith('.md') });
  }

  const paths = [...STATIC_PAGES, ...posts.map((p) => `news/${p.slug}`)];
  await write(join(GENERATED_PUBLIC, 'sitemap.xml'), sitemap(paths));
  await write(
    join(GENERATED_PUBLIC, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
  );
  // 給 prerender 用：要產生哪些新聞頁
  await write(join(GENERATED_DIR, 'prerender.json'), { newsSlugs: posts.map((p) => p.slug) });

  console.log(`✔ 內容建置完成：${posts.length} 篇新聞 × ${LANGS.length} 種語言`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
