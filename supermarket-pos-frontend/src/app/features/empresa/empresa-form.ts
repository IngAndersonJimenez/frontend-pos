import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../shared/ui/form-actions/form-actions';
import { Empresa, EmpresaRequest } from './empresa.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-empresa-form',
  styleUrl: './empresa-form.scss',
  templateUrl: './empresa-form.html',
})
export class EmpresaForm {
  private readonly fb = inject(FormBuilder);
  private currentRecord: Empresa | null = null;

  @Input() idUser: number | null = null;
  @Input() processing = false;
  @Input() set record(value: Empresa | null) {
    this.currentRecord = value;
    this.form.reset({
      tipoDocumento: value?.tipoDocumento ?? '',
      numeroDocumento: value?.numeroDocumento ?? '',
      razonSocial: value?.razonSocial ?? '',
      nombreComercial: value?.nombreComercial ?? '',
      correo: value?.correo ?? '',
      telefono: value?.telefono ?? '',
      direccion: value?.direccion ?? '',
    });
  }

  @Output() saved = new EventEmitter<EmpresaRequest>();

  protected readonly form = this.fb.nonNullable.group({
    tipoDocumento: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(20)]],
    numeroDocumento: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
    razonSocial: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(180)]],
    nombreComercial: ['', Validators.maxLength(180)],
    correo: ['', Validators.maxLength(150)],
    telefono: ['', Validators.maxLength(40)],
    direccion: ['', Validators.maxLength(220)],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing || this.idUser === null) return;

    const value = this.form.getRawValue();
    this.saved.emit({
      idUser: this.idUser,
      tipoDocumento: value.tipoDocumento.trim(),
      numeroDocumento: value.numeroDocumento.trim(),
      razonSocial: value.razonSocial.trim(),
      nombreComercial: this.optional(value.nombreComercial),
      correo: this.optional(value.correo),
      telefono: this.optional(value.telefono),
      direccion: this.optional(value.direccion),
    });
  }

  protected get isUpdate(): boolean {
    return this.currentRecord !== null;
  }

  private optional(value: string): string | null {
    return value.trim() || null;
  }
}
