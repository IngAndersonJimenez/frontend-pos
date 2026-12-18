import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-form-actions',
  styleUrl: './form-actions.scss',
  templateUrl: './form-actions.html',
})
export class FormActions {
  @Input() processing = false;
  @Input() disabled = false;
  @Input() saveLabel = 'Guardar';
  @Input() cancelLabel = 'Cancelar';
  @Output() cancelled = new EventEmitter<void>();
  @Output() submitted = new EventEmitter<void>();
}
