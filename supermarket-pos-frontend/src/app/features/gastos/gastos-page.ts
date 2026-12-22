import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthSession } from '../../core/services/auth-session';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { MedioPago } from '../administracion/medios-pago/medio-pago.model';
import { SucursalApi } from '../administracion/sucursales/sucursal-api';
import { Sucursal } from '../administracion/sucursales/sucursal.model';
import { ProveedorApi } from '../proveedores/proveedor-api';
import { Proveedor } from '../proveedores/proveedor.model';
import { CashSession } from '../ventas/models/pos.models';
import { PosApi } from '../ventas/services/pos-api';
import { GastoApi } from './gasto-api';
import {
  CategoriaGasto,
  EstadoGastoFilter,
  Gasto,
  GastoFilterParams,
  GastoRequest,
  GastoResumen,
  OrigenFondosGasto,
} from './gasto.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule],
  selector: 'app-gastos-page',
  styleUrl: './gastos-page.scss',
  templateUrl: './gastos-page.html',
})
export class GastosPage implements OnInit {
  private readonly api = inject(GastoApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly proveedorApi = inject(ProveedorApi);
  private readonly posApi = inject(PosApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<Gasto[]>([]);
  protected readonly summary = signal<GastoResumen>({
    totalRegistrado: 0,
    cantidadRegistrada: 0,
    promedioPorGasto: 0,
    porCategoria: [],
  });
  protected readonly categories = signal<CategoriaGasto[]>([]);
  protected readonly branches = signal<Sucursal[]>([]);
  protected readonly paymentMethods = signal<MedioPago[]>([]);
  protected readonly providers = signal<Proveedor[]>([]);
  protected readonly openSession = signal<CashSession | null>(null);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly exporting = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // Filtros y paginación
  protected readonly q = signal('');
  protected readonly desde = signal(this.firstDayOfCurrentMonth());
  protected readonly hasta = signal(this.todayIso());
  protected readonly filterSucursalId = signal<number | null>(null);
  protected readonly filterCategoriaId = signal<number | null>(null);
  protected readonly filterMedioPagoId = signal<number | null>(null);
  protected readonly filterEstado = signal<EstadoGastoFilter>('TODOS');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  // Modal de formulario (crear / editar / duplicar)
  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly editingClosedCashSession = signal(false);
  protected readonly duplicatedFromId = signal<number | null>(null);

  protected formSucursalId: number | null = null;
  protected formCategoriaId: number | null = null;
  protected formMedioPagoId: number | null = null;
  protected formProveedorId: number | null = null;
  protected formFecha = this.todayIso();
  protected formConcepto = '';
  protected formBeneficiario = '';
  protected formNumeroSoporte = '';
  protected formMonto: number | null = null;
  protected formOrigenFondos: OrigenFondosGasto = 'EXTERNO';
  protected formObservacion = '';

  // Modal de anulación
  protected readonly cancelTarget = signal<Gasto | null>(null);
  protected cancelReason = '';

  // Modal de categorías de gasto
  protected readonly categoriesOpen = signal(false);
  protected readonly editingCategoryId = signal<number | null>(null);
  protected catCodigo = '';
  protected catNombre = '';
  protected catDescripcion = '';
  protected catActivo = true;

  protected readonly activeCategories = computed(() =>
    this.categories().filter((c) => c.activo),
  );

  protected readonly topCategory = computed(() => {
    const list = this.summary().porCategoria;
    return list.length > 0 ? list[0] : null;
  });

  protected readonly statusTabs: { value: EstadoGastoFilter; label: string }[] = [
    { value: 'TODOS', label: 'Todos' },
    { value: 'REGISTRADO', label: 'Registrados' },
    { value: 'ANULADO', label: 'Anulados' },
  ];

  ngOnInit(): void {
    this.loadCatalogs();
    this.refreshAll(0);
  }

  protected refreshAll(targetPage = this.page()): void {
    this.loadSummary();
    this.load(targetPage);
  }

  protected loadSummary(): void {
    this.api
      .resumen(this.currentFilters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.summary.set(res),
        error: () => {},
      });
  }

  protected load(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listar({ ...this.currentFilters(), page: targetPage, size: 15 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.items.set(res.content);
          this.page.set(res.number);
          this.totalPages.set(res.totalPages);
          this.totalElements.set(res.totalElements);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar los gastos.'));
        },
      });
  }

  protected selectStatus(estado: EstadoGastoFilter): void {
    this.filterEstado.set(estado);
    this.load(0);
  }

  protected clearFilters(): void {
    this.q.set('');
    this.desde.set(this.firstDayOfCurrentMonth());
    this.hasta.set(this.todayIso());
    this.filterSucursalId.set(null);
    this.filterCategoriaId.set(null);
    this.filterMedioPagoId.set(null);
    this.filterEstado.set('TODOS');
    this.refreshAll(0);
  }

  protected openCreate(): void {
    this.error.set('');
    this.notice.set('');
    this.editingId.set(null);
    this.duplicatedFromId.set(null);
    this.editingClosedCashSession.set(false);
    this.formSucursalId = this.branches()[0]?.id ?? null;
    this.formCategoriaId = this.activeCategories()[0]?.id ?? null;
    this.formMedioPagoId = this.paymentMethods()[0]?.id ?? null;
    this.formProveedorId = null;
    this.formFecha = this.todayIso();
    this.formConcepto = '';
    this.formBeneficiario = '';
    this.formNumeroSoporte = '';
    this.formMonto = null;
    this.formOrigenFondos = 'EXTERNO';
    this.formObservacion = '';
    this.refreshOpenSession();
    this.formOpen.set(true);
  }

  protected openEdit(gasto: Gasto): void {
    if (gasto.estado === 'ANULADO') return;
    this.error.set('');
    this.notice.set('');
    this.editingId.set(gasto.id);
    this.duplicatedFromId.set(null);
    this.editingClosedCashSession.set(
      gasto.origenFondos === 'CAJA_SESION' && gasto.cajaSesionEstado !== 'ABIERTA',
    );
    this.fillFormFromGasto(gasto, gasto.fechaGasto, gasto.numeroSoporte ?? '');
    this.formOrigenFondos = gasto.origenFondos;
    this.refreshOpenSession();
    this.formOpen.set(true);
  }

  protected duplicate(gasto: Gasto): void {
    this.error.set('');
    this.notice.set('');
    this.editingId.set(null);
    this.duplicatedFromId.set(gasto.id);
    this.editingClosedCashSession.set(false);
    this.fillFormFromGasto(gasto, this.todayIso(), '');
    this.formOrigenFondos = 'EXTERNO';
    this.refreshOpenSession();
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editingId.set(null);
    this.duplicatedFromId.set(null);
    this.editingClosedCashSession.set(false);
  }

  protected onProviderChange(): void {
    if (!this.formBeneficiario.trim() && this.formProveedorId) {
      const p = this.providers().find((item) => item.id === Number(this.formProveedorId));
      if (p) {
        this.formBeneficiario = p.razonSocial;
      }
    }
  }

  protected submitForm(): void {
    if (this.saving()) return;
    const sucursalId = Number(this.formSucursalId);
    const categoriaGastoId = Number(this.formCategoriaId);
    const medioPagoId = Number(this.formMedioPagoId);
    const monto = Number(this.formMonto);

    if (!sucursalId || sucursalId <= 0) {
      this.error.set('Selecciona una sucursal.');
      return;
    }
    if (!categoriaGastoId || categoriaGastoId <= 0) {
      this.error.set('Selecciona una categoría de gasto.');
      return;
    }
    if (!medioPagoId || medioPagoId <= 0) {
      this.error.set('Selecciona un medio de pago.');
      return;
    }
    if (!this.formConcepto.trim()) {
      this.error.set('Ingresa el concepto del gasto.');
      return;
    }
    if (!Number.isFinite(monto) || monto <= 0) {
      this.error.set('Ingresa un monto mayor que cero.');
      return;
    }
    if (this.formOrigenFondos === 'CAJA_SESION' && !this.editingClosedCashSession() && !this.openSession()) {
      this.error.set('No hay una sesión de caja abierta para descontar este gasto.');
      return;
    }

    const editing = this.editingId();
    const editingItem = editing ? this.items().find((g) => g.id === editing) : null;
    const cajaSesionId =
      this.formOrigenFondos === 'CAJA_SESION'
        ? this.editingClosedCashSession()
          ? (editingItem?.cajaSesionId ?? null)
          : (this.openSession()?.id ?? editingItem?.cajaSesionId ?? null)
        : null;

    const payload: GastoRequest = {
      sucursalId,
      categoriaGastoId,
      medioPagoId,
      proveedorId: this.formProveedorId ? Number(this.formProveedorId) : null,
      fechaGasto: this.formFecha || this.todayIso(),
      concepto: this.formConcepto.trim(),
      beneficiario: this.formBeneficiario.trim() || null,
      numeroSoporte: this.formNumeroSoporte.trim() || null,
      monto: Number(monto.toFixed(2)),
      origenFondos: this.formOrigenFondos,
      cajaSesionId,
      observacion: this.formObservacion.trim() || null,
    };

    this.saving.set(true);
    this.error.set('');
    const request$ = editing ? this.api.actualizar(editing, payload) : this.api.crear(payload);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.editingId.set(null);
        this.duplicatedFromId.set(null);
        this.notice.set(
          editing
            ? `Gasto #${saved.id} actualizado correctamente.`
            : `Gasto #${saved.id} registrado por $${saved.monto.toLocaleString('es-CO')}.`,
        );
        this.refreshAll(editing ? this.page() : 0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible guardar el gasto.'));
      },
    });
  }

  protected openCancel(gasto: Gasto): void {
    if (gasto.estado === 'ANULADO') return;
    this.error.set('');
    this.cancelTarget.set(gasto);
    this.cancelReason = '';
  }

  protected closeCancel(): void {
    if (this.saving()) return;
    this.cancelTarget.set(null);
    this.cancelReason = '';
  }

  protected confirmCancel(): void {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    if (!this.cancelReason.trim()) {
      this.error.set('Indica el motivo de anulación.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .anular(target.id, this.cancelReason.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cancelled) => {
          this.saving.set(false);
          this.cancelTarget.set(null);
          this.cancelReason = '';
          this.notice.set(
            cancelled.origenFondos === 'CAJA_SESION'
              ? `Gasto #${cancelled.id} anulado y efectivo reversado en caja.`
              : `Gasto #${cancelled.id} anulado correctamente.`,
          );
          this.refreshAll(this.page());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible anular el gasto.'));
        },
      });
  }

  protected exportCsv(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.error.set('');

    this.api
      .listar({ ...this.currentFilters(), page: 0, size: 1000 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.exporting.set(false);
          if (!res.content.length) {
            this.error.set('No hay gastos con los filtros actuales para exportar.');
            return;
          }
          const headers = [
            'ID',
            'Fecha',
            'Categoría',
            'Concepto',
            'Beneficiario',
            'Soporte',
            'Sucursal',
            'Medio de pago',
            'Origen fondos',
            'Sesión caja',
            'Monto',
            'Estado',
            'Observación',
          ];
          const escape = (val: string | number | null | undefined): string => {
            const text = val === null || val === undefined ? '' : String(val);
            return `"${text.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
          };
          const rows = res.content.map((g) =>
            [
              g.id,
              g.fechaGasto,
              g.categoriaNombre,
              g.concepto,
              g.beneficiario ?? g.proveedorNombre ?? '',
              g.numeroSoporte ?? '',
              g.sucursalNombre,
              g.medioPagoDescripcion,
              g.origenFondos === 'CAJA_SESION' ? 'Caja abierta' : 'Externo',
              g.cajaSesionId ?? '',
              g.monto.toFixed(2),
              g.estado,
              g.observacion ?? '',
            ]
              .map(escape)
              .join(','),
          );
          const csv = '\uFEFF' + [headers.map(escape).join(','), ...rows].join('\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `gastos_${this.desde() || 'inicio'}_${this.hasta() || this.todayIso()}.csv`;
          link.click();
          URL.revokeObjectURL(url);
          this.notice.set(`Exportados ${res.content.length} gasto(s) a CSV.`);
        },
        error: (err: unknown) => {
          this.exporting.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible exportar los gastos.'));
        },
      });
  }

  protected openCategories(): void {
    this.error.set('');
    this.resetCategoryForm();
    this.categoriesOpen.set(true);
    this.loadCategories();
  }

  protected closeCategories(): void {
    if (this.saving()) return;
    this.categoriesOpen.set(false);
    this.resetCategoryForm();
  }

  protected editCategory(cat: CategoriaGasto): void {
    this.editingCategoryId.set(cat.id);
    this.catCodigo = cat.codigo;
    this.catNombre = cat.nombre;
    this.catDescripcion = cat.descripcion ?? '';
    this.catActivo = cat.activo;
  }

  protected resetCategoryForm(): void {
    this.editingCategoryId.set(null);
    this.catCodigo = '';
    this.catNombre = '';
    this.catDescripcion = '';
    this.catActivo = true;
  }

  protected submitCategory(): void {
    if (this.saving()) return;
    if (!this.catCodigo.trim() || !this.catNombre.trim()) {
      this.error.set('El código y el nombre de la categoría son obligatorios.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const payload = {
      codigo: this.catCodigo.trim().toUpperCase(),
      nombre: this.catNombre.trim(),
      descripcion: this.catDescripcion.trim() || null,
      activo: this.catActivo,
    };
    const id = this.editingCategoryId();
    const req$ = id ? this.api.actualizarCategoria(id, payload) : this.api.crearCategoria(payload);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.resetCategoryForm();
        this.loadCategories();
        this.notice.set(id ? 'Categoría de gasto actualizada.' : 'Categoría de gasto creada.');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible guardar la categoría de gasto.'));
      },
    });
  }

  private fillFormFromGasto(gasto: Gasto, fecha: string, soporte: string): void {
    this.formSucursalId = gasto.sucursalId;
    this.formCategoriaId = gasto.categoriaGastoId;
    this.formMedioPagoId = gasto.medioPagoId;
    this.formProveedorId = gasto.proveedorId;
    this.formFecha = fecha;
    this.formConcepto = gasto.concepto;
    this.formBeneficiario = gasto.beneficiario ?? '';
    this.formNumeroSoporte = soporte;
    this.formMonto = Number(gasto.monto);
    this.formObservacion = gasto.observacion ?? '';
  }

  private currentFilters(): GastoFilterParams {
    return {
      sucursalId: this.filterSucursalId(),
      categoriaId: this.filterCategoriaId(),
      medioPagoId: this.filterMedioPagoId(),
      estado: this.filterEstado(),
      q: this.q(),
      desde: this.desde(),
      hasta: this.hasta(),
    };
  }

  private loadCatalogs(): void {
    this.loadCategories();
    this.refreshOpenSession();

    const empresaId = this.authSession.session()?.idUser;
    if (empresaId) {
      this.sucursalApi
        .listar(0, 100, '', empresaId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            this.branches.set(res.content);
            if (!this.formSucursalId && res.content.length > 0) {
              this.formSucursalId = res.content[0].id;
            }
          },
          error: () => {},
        });
    }

    this.posApi
      .paymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.paymentMethods.set(res.content);
          if (!this.formMedioPagoId && res.content.length > 0) {
            this.formMedioPagoId = res.content[0].id;
          }
        },
        error: () => {},
      });

    this.proveedorApi
      .listar({ page: 0, size: 200, activo: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.providers.set(res.content),
        error: () => {},
      });
  }

  private loadCategories(): void {
    this.api
      .listarCategorias()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.categories.set(res),
        error: () => {},
      });
  }

  private refreshOpenSession(): void {
    this.posApi
      .currentOpenSession()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (session) => this.openSession.set(session?.estado === 'ABIERTA' ? session : null),
        error: () => this.openSession.set(null),
      });
  }

  private todayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private firstDayOfCurrentMonth(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  }
}
