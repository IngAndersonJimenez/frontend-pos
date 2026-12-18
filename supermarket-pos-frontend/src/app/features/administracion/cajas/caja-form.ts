import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { AuthSession } from '../../../core/services/auth-session';
import { CajaApi } from './caja-api';
import { Caja, CajaRequest, SucursalOption } from './caja.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-caja-form',
  styleUrl: '../../catalogos/catalog-form.scss',
  templateUrl: './caja-form.html',
})
export class CajaForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CajaApi);
  private readonly authSession = inject(AuthSession);
  private branchSearchTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly branches = signal<SucursalOption[]>([]);
  protected readonly branchLoading = signal(false);
  protected readonly branchError = signal('');
  protected readonly form = this.fb.nonNullable.group({
    sucursalId: [0, [Validators.required, Validators.min(1)]],
    codigo: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
    descripcion: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
  });
  private currentRecord: Caja | null = null;

  @Input() processing = false;
  @Input() set record(value: Caja | null) {
    this.currentRecord = value;
    this.form.reset({
      sucursalId: value?.sucursalId ?? 0,
      codigo: value?.codigo ?? '',
      descripcion: value?.descripcion ?? '',
    });
    if (value) this.includeCurrentBranch(value);
  }
  @Output() saved = new EventEmitter<CajaRequest>();
  @Output() cancelled = new EventEmitter<void>();

  ngOnInit(): void {
    this.loadBranches('');
  }

  protected searchBranches(event: Event): void {
    const q = (event.target as HTMLInputElement).value.trim();
    if (this.branchSearchTimer) clearTimeout(this.branchSearchTimer);
    this.branchSearchTimer = setTimeout(() => this.loadBranches(q), 250);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({ sucursalId: value.sucursalId, codigo: value.codigo.trim(), descripcion: value.descripcion.trim() });
  }

  private loadBranches(q: string): void {
    const empresaId = this.authSession.session()?.idUser;
    if (!empresaId || !Number.isInteger(empresaId) || empresaId <= 0) {
      this.branchError.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.');
      return;
    }
    this.branchLoading.set(true);
    this.branchError.set('');
    this.api.sucursalesDisponibles(0, 50, q, empresaId).subscribe({
      next: (page) => {
        const options = [...page.content];
        if (this.currentRecord && !options.some((branch) => branch.id === this.currentRecord?.sucursalId)) {
          options.unshift({
            id: this.currentRecord.sucursalId,
            codigo: this.currentRecord.sucursalCodigo,
            nombre: this.currentRecord.sucursalNombre,
            activa: this.currentRecord.sucursalActiva,
          });
        }
        this.branches.set(options);
        this.branchLoading.set(false);
      },
      error: (error: unknown) => {
        this.branchError.set(httpErrorMessage(error, 'No se pudieron consultar las sucursales de la empresa.'));
        this.branchLoading.set(false);
      },
    });
  }

  private includeCurrentBranch(record: Caja): void {
    if (!this.branches().some((branch) => branch.id === record.sucursalId)) {
      this.branches.update((options) => [{
        id: record.sucursalId,
        codigo: record.sucursalCodigo,
        nombre: record.sucursalNombre,
        activa: record.sucursalActiva,
      }, ...options]);
    }
  }
}
