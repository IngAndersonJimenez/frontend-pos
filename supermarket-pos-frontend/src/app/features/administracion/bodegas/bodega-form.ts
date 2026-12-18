import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Bodega, BodegaRequest } from './bodega.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-bodega-form',
  styleUrl: '../../catalogos/catalog-form.scss',
  templateUrl: './bodega-form.html',
})
export class BodegaForm {
  private readonly fb = inject(FormBuilder);
  private sucursalIdValue = 0;

  protected readonly form = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    tipo: ['VENTA', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
  });

  @Input() processing = false;
  @Input() set sucursalId(value: number) { this.sucursalIdValue = value; }
  @Input() set record(value: Bodega | null) {
    this.form.reset({ codigo: value?.codigo ?? '', nombre: value?.nombre ?? '', tipo: value?.tipo ?? 'VENTA' });
  }
  @Output() saved = new EventEmitter<BodegaRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing || this.sucursalIdValue <= 0) return;
    const value = this.form.getRawValue();
    this.saved.emit({ sucursalId: this.sucursalIdValue, codigo: value.codigo.trim(), nombre: value.nombre.trim(), tipo: value.tipo.trim() });
  }
}
