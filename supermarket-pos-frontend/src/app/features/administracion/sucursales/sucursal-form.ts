import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Sucursal, SucursalRequest } from './sucursal.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-sucursal-form',
  styleUrl: '../../catalogos/catalog-form.scss',
  templateUrl: './sucursal-form.html',
})
export class SucursalForm {
  private readonly fb = inject(FormBuilder);
  @Input() processing = false;
  @Input() set record(value: Sucursal | null) {
    this.form.reset({
      codigo: value?.codigo ?? '',
      nombre: value?.nombre ?? '',
      direccion: value?.direccion ?? '',
      telefono: value?.telefono ?? '',
      ciudad: value?.ciudad ?? '',
    });
  }
  @Output() saved = new EventEmitter<SucursalRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    direccion: ['', Validators.maxLength(220)],
    telefono: ['', Validators.maxLength(40)],
    ciudad: ['', Validators.maxLength(100)],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({
      codigo: value.codigo.trim(),
      nombre: value.nombre.trim(),
      direccion: value.direccion.trim() || null,
      telefono: value.telefono.trim() || null,
      ciudad: value.ciudad.trim() || null,
    });
  }
}
