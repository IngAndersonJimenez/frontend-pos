import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../shared/ui/form-actions/form-actions';
import { CLIENTE_DOCUMENT_TYPES, Cliente, ClienteRequest } from './cliente.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-cliente-form',
  styleUrl: '../catalogos/catalog-form.scss',
  templateUrl: './cliente-form.html',
})
export class ClienteForm {
  private readonly fb = inject(FormBuilder);

  protected readonly documentTypes = CLIENTE_DOCUMENT_TYPES;
  protected readonly form = this.fb.nonNullable.group({
    tipoDocumento: ['CC', [Validators.maxLength(20)]],
    numeroDocumento: ['', [Validators.maxLength(30)]],
    nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(180)]],
    correo: ['', [Validators.email, Validators.maxLength(150)]],
    telefono: ['', [Validators.maxLength(40)]],
    direccion: ['', [Validators.maxLength(220)]],
  });

  @Input({ required: true }) empresaId!: number;
  @Input() processing = false;
  @Input() set record(value: Cliente | null) {
    this.form.reset({
      tipoDocumento: value?.tipoDocumento ?? 'CC',
      numeroDocumento: value?.numeroDocumento ?? '',
      nombre: value?.nombre ?? '',
      correo: value?.correo ?? '',
      telefono: value?.telefono ?? '',
      direccion: value?.direccion ?? '',
    });
  }
  @Output() saved = new EventEmitter<ClienteRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) {
      return;
    }

    const value = this.form.getRawValue();
    const numeroDocumento = value.numeroDocumento.trim();
    this.saved.emit({
      empresaId: this.empresaId,
      tipoDocumento: numeroDocumento ? value.tipoDocumento.trim() || 'CC' : null,
      numeroDocumento: numeroDocumento || null,
      nombre: value.nombre.trim(),
      correo: value.correo.trim() || null,
      telefono: value.telefono.trim() || null,
      direccion: value.direccion.trim() || null,
      activo: null,
    });
  }
}
