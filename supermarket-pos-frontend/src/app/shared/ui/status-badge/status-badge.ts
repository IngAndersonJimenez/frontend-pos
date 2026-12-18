import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-status-badge',
  styleUrl: './status-badge.scss',
  template: '<span class="badge" [class.badge--active]="active" [class.badge--inactive]="!active">{{ label || (active ? "Activo" : "Inactivo") }}</span>',
})
export class StatusBadge {
  @Input() active = false;
  @Input() label = '';
}
