import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Seo } from '../../core/seo/seo';
import { MAILBOX_OPEN } from '../../core/site/mailbox';
import { RESIDENT_OPEN } from '../../core/site/resident';
import { PageShell } from '../../shared/page-shell';
import { PRIVACY, UPDATED } from './privacy-text';

/**
 * 隱私權說明：島上存了什麼、誰看得到、怎麼刪（內容在 privacy-text.ts）。
 * Google 登入的同意畫面會連到這裡。信箱開放了才寫出來；島民證先寫，沒開放時多一句說明
 */
@Component({
  selector: 'app-privacy',
  imports: [NgTemplateOutlet, PageShell, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './privacy.html',
  styleUrl: './privacy.css',
})
export class PrivacyPage {
  protected readonly i18n = inject(I18n);
  protected readonly text = computed(() => PRIVACY[this.i18n.lang()]);
  protected readonly updated = UPDATED;
  protected readonly residentOpen = RESIDENT_OPEN;
  protected readonly mailboxOpen = MAILBOX_OPEN;

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const { title, lead } = this.text();
      seo.set({ path: 'privacy', title, description: lead });
    });
  }
}
