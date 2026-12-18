import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Marca, MarcaRequest } from './marca.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-marca-form',
  styleUrl: '../catalog-form.scss',
  templateUrl: './marca-form.html',
})
export class MarcaForm {
  private readonly fb = inject(FormBuilder);
  private recordActivo = true;
  @Input() set record(value: Marca | null) {
    this.recordActivo = value?.activo ?? true;
    this.form.reset({ descripcion: value?.descripcion ?? '', abreviatura: value?.abreviatura ?? '' });
  }
  @Input() processing = false;
  @Output() saved = new EventEmitter<MarcaRequest>();
  @Output() cancelled = new EventEmitter<void>();
  protected readonly form = this.fb.nonNullable.group({
    descripcion: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    abreviatura: ['', Validators.maxLength(40)],
  });
  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({ descripcion: value.descripcion.trim(), abreviatura: value.abreviatura.trim() || null, activo: this.recordActivo });
  }
}
