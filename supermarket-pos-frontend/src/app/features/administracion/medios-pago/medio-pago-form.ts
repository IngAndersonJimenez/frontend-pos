import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { MedioPago, MedioPagoRequest } from './medio-pago.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-medio-pago-form',
  styleUrls: ['../../catalogos/catalog-form.scss', './medio-pago-form.scss'],
  templateUrl: './medio-pago-form.html',
})
export class MedioPagoForm {
  private readonly fb = inject(FormBuilder);

  protected readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
    descripcion: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    requiereReferencia: [false],
  });

  @Input() processing = false;
  @Input() set record(value: MedioPago | null) {
    this.form.reset({
      codigo: value?.codigo ?? '',
      descripcion: value?.descripcion ?? '',
      requiereReferencia: value?.requiereReferencia ?? false,
    });
  }
  @Output() saved = new EventEmitter<MedioPagoRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) {
      return;
    }

    const value = this.form.getRawValue();
    this.saved.emit({
      codigo: value.codigo.trim().toUpperCase(),
      descripcion: value.descripcion.trim(),
      requiereReferencia: value.requiereReferencia,
      activo: null,
    });
  }
}
