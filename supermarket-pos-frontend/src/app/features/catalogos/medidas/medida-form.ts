import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Medida, MedidaRequest } from './medida.model';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [ReactiveFormsModule, FormActions], selector: 'app-medida-form', styleUrl: '../catalog-form.scss', templateUrl: './medida-form.html' })
export class MedidaForm {
  private readonly fb = inject(FormBuilder);
  private recordActivo = true;
  @Input() set record(value: Medida | null) { this.recordActivo = value?.activo ?? true; this.form.reset({ descripcion: value?.descripcion ?? '', abreviatura: value?.abreviatura ?? '', tipoMedida: value?.tipoMedida ?? '' }); }
  @Input() processing = false;
  @Output() saved = new EventEmitter<MedidaRequest>();
  @Output() cancelled = new EventEmitter<void>();
  protected readonly form = this.fb.nonNullable.group({
    descripcion: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    abreviatura: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(20)]],
    tipoMedida: ['', [Validators.required, Validators.pattern(/\S/)]],
  });
  protected submit(): void {
    this.form.markAllAsTouched(); if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({ descripcion: value.descripcion.trim(), abreviatura: value.abreviatura.trim(), tipoMedida: value.tipoMedida.trim(), activo: this.recordActivo });
  }
}
