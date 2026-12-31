import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthSession } from '../../../core/services/auth-session';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { BodegaApi } from '../../administracion/bodegas/bodega-api';
import { Bodega } from '../../administracion/bodegas/bodega.model';
import { SucursalApi } from '../../administracion/sucursales/sucursal-api';
import { ProveedorApi } from '../../proveedores/proveedor-api';
import { Proveedor } from '../../proveedores/proveedor.model';
import { OrdenCompraApi } from '../ordenes/orden-compra-api';
import { SugeridoCompraApi } from './sugerido-compra-api';
import {
  ClaseAbc,
  ConfianzaForecast,
  PrioridadSugerido,
  SugeridoCompraItem,
  SugeridoCompraResponse,
  TipoSugerido,
} from './sugerido-compra.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink],
  selector: 'app-sugerido-compra-page',
  styleUrl: './sugerido-compra-page.scss',
  templateUrl: './sugerido-compra-page.html',
})
export class SugeridoCompraPage implements OnInit {
  private readonly api = inject(SugeridoCompraApi);
  private readonly ordenCompraApi = inject(OrdenCompraApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly proveedorApi = inject(ProveedorApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly bodegas = signal<Bodega[]>([]);
  protected readonly proveedores = signal<Proveedor[]>([]);
  protected readonly resultado = signal<SugeridoCompraResponse | null>(null);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly calcStatus = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  protected readonly calcSummary = signal('');

  // Filters
  protected bodegaId: number | null = null;
  protected proveedorId: number | null = null;
  protected mesesHistorial = 6;
  protected diasCobertura = 30;
  protected nivelServicioZ = 1.645;
  protected modoServicio: 'ABC' | '1.28' | '1.645' | '2.33' = 'ABC';
  protected tipoSugerido: TipoSugerido = 'INTERMEDIO';
  protected claseAbc: ClaseAbc | '' = '';
  protected soloReponer = true;
  protected prioridad: PrioridadSugerido | '' = '';
  protected readonly skuFiltro = signal('');
  protected readonly descripcionFiltro = signal('');

  // Selection map: productoId -> selected item, plus manual quantity overrides
  protected readonly selectedIds = signal<Set<number>>(new Set());
  protected readonly cantidadesEditadas = signal<Record<number, number>>({});

  protected readonly filteredItems = computed(() => {
    const items = this.resultado()?.items ?? [];
    const sku = this.skuFiltro().trim().toLowerCase();
    const desc = this.descripcionFiltro().trim().toLowerCase();
    if (!sku && !desc) return items;
    return items.filter((item) => {
      const okSku = !sku || item.sku.toLowerCase().includes(sku);
      const okDesc = !desc || item.descripcion.toLowerCase().includes(desc);
      return okSku && okDesc;
    });
  });

  protected readonly selectableItems = computed(() =>
    this.filteredItems().filter((i) => i.proveedorId !== null),
  );

  protected readonly selectedItems = computed(() => {
    const ids = this.selectedIds();
    return (this.resultado()?.items ?? []).filter(
      (i) => ids.has(i.productoId) && i.proveedorId !== null,
    );
  });

  protected readonly selectedTotal = computed(() =>
    this.selectedItems().reduce((sum, i) => sum + this.costoLineaEfectivo(i), 0),
  );

  protected readonly allSelected = computed(() => {
    const selectable = this.selectableItems();
    const ids = this.selectedIds();
    return selectable.length > 0 && selectable.every((i) => ids.has(i.productoId));
  });

  ngOnInit(): void {
    this.cargarCatalogos();
  }

  protected cargarCatalogos(): void {
    const empresaId = this.authSession.session()?.idUser ?? 1;
    this.proveedorApi
      .listar({ page: 0, size: 200, activo: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.proveedores.set(res.content),
        error: () => {},
      });

    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const activas = res.content.filter((s) => s.activo);
          if (!activas.length) return;
          this.bodegaApi
            .listarPorSucursal(activas[0].id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (bodegas) => {
                const list = bodegas.filter((b) => b.activo);
                this.bodegas.set(list);
                if (list.length > 0 && !this.bodegaId) {
                  this.bodegaId = list[0].id;
                  this.calcular();
                }
              },
              error: (err) => this.error.set(httpErrorMessage(err, 'No fue posible cargar las bodegas.')),
            });
        },
        error: (err) => this.error.set(httpErrorMessage(err, 'No fue posible cargar las sucursales.')),
      });
  }

  protected calcular(): void {
    if (!this.bodegaId) {
      this.error.set('Selecciona una bodega para calcular el sugerido.');
      this.calcStatus.set('error');
      this.calcSummary.set('No hay una bodega seleccionada.');
      return;
    }
    const startedAt = performance.now();
    this.loading.set(true);
    this.calcStatus.set('loading');
    this.calcSummary.set('Analizando ventas históricas, stock en tránsito y clasificación ABC...');
    this.error.set('');
    this.notice.set('');
    this.selectedIds.set(new Set());
    this.cantidadesEditadas.set({});

    const usarZPorAbc = this.modoServicio === 'ABC';
    const zManual = usarZPorAbc ? 1.645 : Number(this.modoServicio);
    this.nivelServicioZ = zManual;

    this.api
      .calcular({
        bodegaId: this.bodegaId,
        proveedorId: this.proveedorId,
        mesesHistorial: this.mesesHistorial,
        diasCobertura: this.diasCobertura,
        nivelServicioZ: zManual,
        usarZPorAbc,
        tipoSugerido: this.tipoSugerido,
        claseAbc: this.claseAbc,
        soloReponer: this.soloReponer,
        prioridad: this.prioridad,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
          const now = new Date();
          const hhmmss = now.toLocaleTimeString('es-CO', { hour12: false });
          this.resultado.set(res);
          this.loading.set(false);
          this.calcStatus.set('success');
          this.calcSummary.set(
            `Cálculo completado a las ${hhmmss} (${elapsedMs} ms): ${res.totalEvaluados} producto(s) evaluado(s), ${res.items.length} mostrado(s).`,
          );
        },
        error: (err) => {
          const msg = httpErrorMessage(err, 'No fue posible calcular el sugerido de compras.');
          this.error.set(msg);
          this.loading.set(false);
          this.calcStatus.set('error');
          this.calcSummary.set(msg);
        },
      });
  }

  protected limpiarFiltrosTexto(): void {
    this.skuFiltro.set('');
    this.descripcionFiltro.set('');
  }

  protected toggleSelectAll(): void {
    if (this.allSelected()) {
      this.selectedIds.set(new Set());
    } else {
      this.selectedIds.set(new Set(this.selectableItems().map((i) => i.productoId)));
    }
  }

  protected cantidadEfectiva(item: SugeridoCompraItem): number {
    const override = this.cantidadesEditadas()[item.productoId];
    return override !== undefined ? override : item.cantidadSugeridaPresentacion;
  }

  protected costoLineaEfectivo(item: SugeridoCompraItem): number {
    return this.cantidadEfectiva(item) * item.costoReferenciaUnitario;
  }

  protected actualizarCantidad(item: SugeridoCompraItem, raw: number | string): void {
    const parsed = Number(raw);
    const val = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    this.cantidadesEditadas.update((prev) => ({ ...prev, [item.productoId]: val }));
    if (val > 0 && item.proveedorId !== null && !this.selectedIds().has(item.productoId)) {
      const next = new Set(this.selectedIds());
      next.add(item.productoId);
      this.selectedIds.set(next);
    }
  }

  protected toggleItem(item: SugeridoCompraItem): void {
    if (item.proveedorId === null) return;
    const next = new Set(this.selectedIds());
    if (next.has(item.productoId)) {
      next.delete(item.productoId);
    } else {
      next.add(item.productoId);
    }
    this.selectedIds.set(next);
  }

  protected seleccionarPorProveedor(proveedorId: number | null): void {
    if (proveedorId === null) return;
    const next = new Set(
      this.selectableItems()
        .filter((i) => i.proveedorId === proveedorId)
        .map((i) => i.productoId),
    );
    this.selectedIds.set(next);
  }

  protected crearBorradores(): void {
    const seleccion = this.selectedItems();
    if (!this.bodegaId || seleccion.length === 0) return;
    const invalidas = seleccion.filter((i) => this.cantidadEfectiva(i) <= 0);
    if (invalidas.length > 0) {
      this.error.set('Ingresa una cantidad mayor que 0 para todos los productos seleccionados antes de crear borradores.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');

    this.api
      .crearBorradores({
        bodegaId: this.bodegaId,
        lineas: seleccion.map((i) => ({
          productoId: i.productoId,
          proveedorId: i.proveedorId!,
          presentacionId: i.presentacionId,
          cantidadPresentacion: this.cantidadEfectiva(i),
          costoUnitarioPresentacion: i.costoReferenciaUnitario,
        })),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.selectedIds.set(new Set());
          this.notice.set(
            `Se crearon ${res.totalBorradoresCreados} borrador(es) de compra agrupados por proveedor. Puedes revisarlos en Compras.`,
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible crear los borradores de compra.'));
        },
      });
  }

  protected crearOrdenes(): void {
    const seleccion = this.selectedItems();
    if (!this.bodegaId || seleccion.length === 0) return;
    const invalidas = seleccion.filter((i) => this.cantidadEfectiva(i) <= 0);
    if (invalidas.length > 0) {
      this.error.set('Ingresa una cantidad mayor que 0 para todos los productos seleccionados antes de crear órdenes.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');

    this.ordenCompraApi
      .crearDesdeSugerido({
        bodegaId: this.bodegaId,
        lineas: seleccion.map((i) => ({
          productoId: i.productoId,
          proveedorId: i.proveedorId!,
          presentacionId: i.presentacionId,
          cantidadPresentacion: this.cantidadEfectiva(i),
          costoUnitarioPresentacion: i.costoReferenciaUnitario,
        })),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.selectedIds.set(new Set());
          this.notice.set(
            `Se crearon ${res.totalOrdenesCreadas} orden(es) de compra agrupadas por proveedor. Puedes aprobarlas en Órdenes de compra.`,
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible crear las órdenes de compra.'));
        },
      });
  }

  protected seleccionarEscenario(tipo: TipoSugerido): void {
    if (this.tipoSugerido === tipo) return;
    this.tipoSugerido = tipo;
    this.calcular();
  }

  protected escenarioLabel(tipo: TipoSugerido): string {
    switch (tipo) {
      case 'MINIMO':
        return 'Mínimo';
      case 'TOTAL':
        return 'Total (+25%)';
      default:
        return 'Intermedio';
    }
  }

  protected prioridadLabel(p: PrioridadSugerido): string {
    switch (p) {
      case 'CRITICO':
        return 'Crítico';
      case 'POR_AGOTAR':
        return 'Por agotar';
      case 'SOBRESTOCK':
        return 'Sobrestock';
      default:
        return 'OK';
    }
  }

  protected confianzaLabel(c: ConfianzaForecast): string {
    switch (c) {
      case 'ALTA':
        return 'Alta';
      case 'MEDIA':
        return 'Media';
      case 'BAJA':
        return 'Baja';
      default:
        return 'Sin historial';
    }
  }
}
