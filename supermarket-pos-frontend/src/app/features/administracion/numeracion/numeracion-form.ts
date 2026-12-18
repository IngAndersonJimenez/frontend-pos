import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthSession } from '../../../core/services/auth-session';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { SucursalApi } from '../sucursales/sucursal-api';
import { Sucursal } from '../sucursales/sucursal.model';
import {
  NUMERACION_DOCUMENT_TYPES,
  NumeracionDocumento,
  NumeracionDocumentoRequest,
} from './numeracion.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-numeracion-form',
  styleUrl: '../../catalogos/catalog-form.scss',
  templateUrl: './numeracion-form.html',
})
export class NumeracionForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly docTypes = NUMERACION_DOCUMENT_TYPES;
  protected readonly branches = signal<Sucursal[]>([]);
  protected readonly branchLoading = signal(false);
  protected readonly branchError = signal('');
  protected readonly minConsecutivoActual = signal(0);

  protected readonly form = this.fb.nonNullable.group({
    sucursalId: [0, [Validators.required, Validators.min(1)]],
    tipoDocumento: ['POS', [Validators.required, Validators.maxLength(30)]],
    prefijo: ['', [Validators.maxLength(20)]],
    numeroInicial: [1, [Validators.required, Validators.min(1)]],
    numeroFinal: [null as number | null],
    consecutivoActual: [0, [Validators.required, Validators.min(0)]],
    resolucion: ['', [Validators.maxLength(100)]],
    fechaInicioVigencia: [''],
    fechaFinVigencia: [''],
  });

  @Input() processing = false;
  @Input() set record(value: NumeracionDocumento | null) {
    this.minConsecutivoActual.set(value?.consecutivoActual ?? 0);
    this.form.reset({
      sucursalId: value?.sucursalId ?? (this.branches()[0]?.id ?? 0),
      tipoDocumento: value?.tipoDocumento ?? 'POS',
      prefijo: value?.prefijo ?? '',
      numeroInicial: value?.numeroInicial ?? 1,
      numeroFinal: value?.numeroFinal ?? null,
      consecutivoActual: value?.consecutivoActual ?? 0,
      resolucion: value?.resolucion ?? '',
      fechaInicioVigencia: value?.fechaInicioVigencia ?? '',
      fechaFinVigencia: value?.fechaFinVigencia ?? '',
    });
  }
  @Output() saved = new EventEmitter<NumeracionDocumentoRequest>();
  @Output() cancelled = new EventEmitter<void>();

  ngOnInit(): void {
    const empresaId = this.authSession.session()?.idUser;
    if (!empresaId || !Number.isInteger(empresaId) || empresaId <= 0) {
      this.branchError.set('La sesión no contiene el identificador de empresa.');
      return;
    }
    this.branchLoading.set(true);
    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.branches.set(page.content);
          if (!this.form.controls.sucursalId.value && page.content.length > 0) {
            const firstActive = page.content.find((b) => b.activo) ?? page.content[0];
            this.form.controls.sucursalId.setValue(firstActive.id);
          }
          this.branchLoading.set(false);
        },
        error: (err: unknown) => {
          this.branchError.set(httpErrorMessage(err, 'No se pudieron consultar las sucursales.'));
          this.branchLoading.set(false);
        },
      });
  }

  protected previewNext(): string {
    const v = this.form.getRawValue();
    const prefijo = v.prefijo.trim().toUpperCase();
    const inicial = Math.max(1, Number(v.numeroInicial) || 1);
    const actual = Math.max(0, Number(v.consecutivoActual) || 0);
    const next = Math.max(actual + 1, inicial);
    return prefijo ? `${prefijo}${next}` : `${v.tipoDocumento || 'POS'}-${next}`;
  }

  protected hasRangeError(): boolean {
    const v = this.form.getRawValue();
    return v.numeroFinal !== null && v.numeroFinal !== undefined && Number(v.numeroFinal) < Number(v.numeroInicial);
  }

  protected hasDateError(): boolean {
    const v = this.form.getRawValue();
    return Boolean(v.fechaInicioVigencia && v.fechaFinVigencia && v.fechaFinVigencia < v.fechaInicioVigencia);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.hasRangeError() || this.hasDateError() || this.processing) {
      return;
    }
    const v = this.form.getRawValue();
    const numFinal = v.numeroFinal === null || v.numeroFinal === undefined || String(v.numeroFinal) === ''
      ? null
      : Number(v.numeroFinal);

    this.saved.emit({
      sucursalId: Number(v.sucursalId),
      tipoDocumento: v.tipoDocumento.trim().toUpperCase(),
      prefijo: v.prefijo.trim().toUpperCase(),
      numeroInicial: Number(v.numeroInicial),
      numeroFinal: numFinal,
      consecutivoActual: Number(v.consecutivoActual),
      resolucion: v.resolucion.trim() || null,
      fechaInicioVigencia: v.fechaInicioVigencia || null,
      fechaFinVigencia: v.fechaFinVigencia || null,
      activo: null,
    });
  }
}
