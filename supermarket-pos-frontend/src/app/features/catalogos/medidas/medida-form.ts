import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Medida, MedidaRequest, TIPO_MEDIDA_OPTIONS, TipoMedida } from './medida.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-medida-form',
  styleUrl: '../catalog-form.scss',
  templateUrl: './medida-form.html',
})
export class MedidaForm {
  private readonly fb = inject(FormBuilder);
  private recordActivo = true;

  protected readonly tipoMedidaOptions = TIPO_MEDIDA_OPTIONS;

  @Input() set record(value: Medida | null) {
    this.recordActivo = value?.activo ?? true;
    const rawTipo = value?.tipoMedida?.toUpperCase() as TipoMedida | undefined;
    const tipoValido = TIPO_MEDIDA_OPTIONS.some((opt) => opt.value === rawTipo) ? rawTipo! : 'UNIDAD';
    this.form.reset({
      descripcion: value?.descripcion ?? '',
      abreviatura: value?.abreviatura ?? '',
      tipoMedida: tipoValido,
    });
  }

  @Input() processing = false;
  @Output() saved = new EventEmitter<MedidaRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly form = this.fb.nonNullable.group({
    descripcion: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    abreviatura: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(20)]],
    tipoMedida: ['UNIDAD' as TipoMedida, [Validators.required]],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({
      descripcion: value.descripcion.trim(),
      abreviatura: value.abreviatura.trim(),
      tipoMedida: value.tipoMedida,
      activo: this.recordActivo,
    });
  }
}
