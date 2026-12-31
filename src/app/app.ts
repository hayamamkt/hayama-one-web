import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PreviewMenu } from './preview/preview-menu';

@Component({
  selector: 'app-root',
  imports: [PreviewMenu, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<router-outlet /><app-preview-menu />',
})
export class App {}
