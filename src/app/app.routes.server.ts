import { RenderMode, ServerRoute } from '@angular/ssr';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LANGS } from './core/i18n/langs';

/** 每個語言都產生一份 */
const perLang = async () => LANGS.map((lang) => ({ lang }));

/** 新聞頁：語言 × build-content 產生的文章清單 */
const perNewsPost = async () => {
  const file = join(process.cwd(), '.generated', 'prerender.json');
  const { newsSlugs } = JSON.parse(await readFile(file, 'utf8')) as { newsSlugs: string[] };
  return LANGS.flatMap((lang) => newsSlugs.map((slug) => ({ lang, slug })));
};

const prerender = (path: string, getPrerenderParams = perLang): ServerRoute => ({
  path,
  renderMode: RenderMode.Prerender,
  getPrerenderParams,
});

export const serverRoutes: ServerRoute[] = [
  prerender(':lang'),
  prerender(':lang/games/breakout-fever-forever'),
  prerender(':lang/games/sigiroll-chronicles'),
  prerender(':lang/games/not-in-the-job-description'),
  prerender(':lang/news'),
  prerender(':lang/news/:slug', perNewsPost),
  { path: '404', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
