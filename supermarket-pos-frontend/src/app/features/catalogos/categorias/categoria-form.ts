import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Categoria, CategoriaRequest } from './categoria.model';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [ReactiveFormsModule, FormActions], selector: 'app-categoria-form', styleUrl: '../catalog-form.scss', templateUrl: './categoria-form.html' })
export class CategoriaForm {
  private readonly fb = inject(FormBuilder);
  private recordActivo = true;
  @Input() set record(value: Categoria | null) {
    this.recordActivo = value?.activo ?? true;
    this.form.reset({ categoriaPadreId: value?.categoriaPadreId ?? null, descripcion: value?.descripcion ?? '' });
  }
  @Input() processing = false;
  @Output() saved = new EventEmitter<CategoriaRequest>();
  @Output() cancelled = new EventEmitter<void>();
  protected readonly form = this.fb.group({
    categoriaPadreId: this.fb.control<number | null>(null, Validators.min(1)),
    descripcion: this.fb.nonNullable.control('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]),
  });
  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({ categoriaPadreId: value.categoriaPadreId, descripcion: value.descripcion.trim(), activo: this.recordActivo });
  }
}
