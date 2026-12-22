import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Impuesto, ImpuestoRequest } from './impuesto.model';

function validatePercentRange(group: AbstractControl): ValidationErrors | null {
  const tipo = group.get('tipo')?.value;
  const porcentaje = Number(group.get('porcentaje')?.value ?? 0);
  if (tipo === 'PORCENTAJE' && porcentaje > 100) {
    return { percentOutOfRange: true };
  }
  return null;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-impuesto-form',
  styleUrl: '../catalog-form.scss',
  templateUrl: './impuesto-form.html',
})
export class ImpuestoForm {
  private readonly fb = inject(FormBuilder);
  private recordActivo = true;

  @Input() set record(value: Impuesto | null) {
    this.recordActivo = value?.activo ?? true;
    this.form.reset({
      codigo: value?.codigo ?? '',
      descripcion: value?.descripcion ?? '',
      porcentaje: value?.porcentaje ?? 0,
      tipo: value?.tipo ?? 'PORCENTAJE',
    });
  }

  @Input() processing = false;
  @Output() saved = new EventEmitter<ImpuestoRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly form = this.fb.nonNullable.group(
    {
      codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
      descripcion: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
      porcentaje: [0, [Validators.required, Validators.min(0)]],
      tipo: ['PORCENTAJE', Validators.required],
    },
    { validators: validatePercentRange },
  );

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({
      codigo: value.codigo.trim(),
      descripcion: value.descripcion.trim(),
      porcentaje: value.porcentaje,
      tipo: value.tipo,
      activo: this.recordActivo,
    });
  }
}
