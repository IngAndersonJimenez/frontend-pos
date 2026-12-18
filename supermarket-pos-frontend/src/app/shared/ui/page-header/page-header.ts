import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { Breadcrumb } from '../../../layout/breadcrumb/breadcrumb';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Breadcrumb],
  selector: 'app-page-header',
  styleUrl: './page-header.scss',
  templateUrl: './page-header.html',
})
export class PageHeader {
  @Input({ required: true }) title = '';
  @Input() description = '';
  @Input() actionLabel = '';
  @Input() actionDisabled = false;
  @Input() breadcrumbLabel = '';
  @Input() showBreadcrumb = true;
  @Input() showAction = true;
  @Input() actionAriaLabel = '';
  @Output() actionClicked = new EventEmitter<void>();

  protected runAction(): void {
    this.actionClicked.emit();
  }
}
