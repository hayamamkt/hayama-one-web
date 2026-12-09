import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { I18n } from '../i18n/i18n';
import { Content } from './content';
import type { NewsPost, NewsSummary } from './news';

export const newsIndexResolver: ResolveFn<NewsSummary[]> = () =>
  inject(Content).newsIndex(inject(I18n).lang());

export const newsPostResolver: ResolveFn<NewsPost | RedirectCommand> = async (route) => {
  const router = inject(Router);
  const post = await inject(Content).newsPost(
    inject(I18n).lang(),
    route.paramMap.get('slug') ?? '',
  );
  return post ?? new RedirectCommand(router.parseUrl('/404'), { skipLocationChange: true });
};
