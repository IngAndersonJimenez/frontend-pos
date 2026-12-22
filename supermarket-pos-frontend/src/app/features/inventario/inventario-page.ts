import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthSession } from '../../core/services/auth-session';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { BodegaApi } from '../administracion/bodegas/bodega-api';
import { Bodega } from '../administracion/bodegas/bodega.model';
import { SucursalApi } from '../administracion/sucursales/sucursal-api';
import { Sucursal } from '../administracion/sucursales/sucursal.model';
import { ProductoApi } from '../catalogos/productos/producto-api';
import { Producto } from '../catalogos/productos/producto.model';
import { InventarioApi } from './inventario-api';
import {
  DisponibilidadCompuesto,
  LoteInventario,
  MovimientoInventario,
  StockItem,
} from './inventario.model';
import { TransferenciasPanel } from './components/transferencias-panel/transferencias-panel';

type InventarioTab = 'existencias' | 'kardex' | 'lotes' | 'transferencias';
type StockFilterMode = 'ALL' | 'WITH_STOCK' | 'NO_STOCK';

@Component({
  selector: 'app-inventario-page',
  imports: [FormsModule, DatePipe, TransferenciasPanel],
  templateUrl: './inventario-page.html',
  styleUrl: './inventario-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventarioPage implements OnInit {
  private readonly inventarioApi = inject(InventarioApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly productoApi = inject(ProductoApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly activeTab = signal<InventarioTab>('existencias');
  protected readonly branches = signal<Sucursal[]>([]);
  protected readonly warehouses = signal<Bodega[]>([]);
  protected readonly products = signal<Producto[]>([]);
  protected readonly selectedBranchId = signal<number | null>(null);
  protected readonly selectedWarehouseId = signal<number | null>(null);

  protected readonly loadingContext = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // Existencias
  protected readonly stockItems = signal<StockItem[]>([]);
  protected readonly stockLoading = signal(false);
  protected readonly stockQuery = signal('');
  protected readonly stockFilter = signal<StockFilterMode>('ALL');
  protected readonly stockPage = signal(0);
  protected readonly stockTotalPages = signal(0);
  protected readonly stockTotalElements = signal(0);

  // Kardex
  protected readonly kardexProductId = signal<number | null>(null);
  protected readonly movements = signal<MovimientoInventario[]>([]);
  protected readonly movementsLoading = signal(false);
  protected readonly movementsPage = signal(0);
  protected readonly movementsTotalPages = signal(0);
  protected readonly movementsTotalElements = signal(0);

  // Lotes
  protected readonly lots = signal<LoteInventario[]>([]);
  protected readonly lotsLoading = signal(false);
  protected readonly lotsDaysFilter = signal<number | null>(null);
  protected readonly lotsOnlyAvailable = signal(true);
  protected readonly lotsPage = signal(0);
  protected readonly lotsTotalPages = signal(0);
  protected readonly lotsTotalElements = signal(0);
  protected readonly expiringLotsCount = signal(0);

  // Modal Ajuste
  protected readonly adjustModalOpen = signal(false);
  protected readonly adjustSaving = signal(false);
  protected readonly adjustError = signal('');
  protected readonly adjustProductSearch = signal('');
  protected adjustProductId: number | null = null;
  protected adjustEntry = true;
  protected adjustQuantity: number | null = 1;
  protected adjustUnitCost: number | null = 0;
  protected adjustObservation = '';
  protected adjustLotNumber = '';
  protected adjustMfgDate = '';
  protected adjustExpDate = '';

  // Modal Armar / Liberar Compuesto
  protected readonly compoundModalOpen = signal(false);
  protected readonly compoundLoading = signal(false);
  protected readonly compoundSaving = signal(false);
  protected readonly compoundError = signal('');
  protected readonly compoundAvailability = signal<DisponibilidadCompuesto | null>(null);
  protected compoundMode: 'ARMAR' | 'DESCOMPONER' = 'ARMAR';
  protected compoundQuantity: number | null = 1;
  protected compoundObservation = '';

  protected readonly visibleUnits = computed(() =>
    this.stockItems().reduce((sum, item) => sum + Number(item.disponible || 0), 0),
  );

  protected readonly visibleValuation = computed(() =>
    this.stockItems().reduce(
      (sum, item) =>
        sum + (Number(item.disponible || 0) + Number(item.reservado || 0)) * Number(item.costoPromedio || 0),
      0,
    ),
  );

  protected readonly filteredProductsForAdjust = computed(() => {
    const q = this.adjustProductSearch().trim().toLowerCase();
    const list = this.products().filter((p) => !p.esCompuesto);
    if (!q) return list;
    return list.filter(
      (p) =>
        p.sku.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        (p.nombreFactura ?? '').toLowerCase().includes(q),
    );
  });

  protected get selectedAdjustProduct(): Producto | undefined {
    return this.products().find((p) => p.id === Number(this.adjustProductId));
  }

  protected get requiresLotFields(): boolean {
    return this.adjustEntry && Boolean(this.selectedAdjustProduct?.controlaVencimiento);
  }

  ngOnInit(): void {
    this.loadInitialContext();
  }

  protected setTab(tab: InventarioTab): void {
    this.activeTab.set(tab);
    this.error.set('');
    if (tab === 'existencias') {
      this.loadStock(0);
    } else if (tab === 'lotes') {
      this.loadLots(0);
    } else if (tab === 'kardex' && this.kardexProductId()) {
      this.loadMovements(0);
    }
  }

  protected onBranchChange(branchId: number | null): void {
    const id = branchId ? Number(branchId) : null;
    this.selectedBranchId.set(id);
    this.selectedWarehouseId.set(null);
    this.warehouses.set([]);
    this.stockItems.set([]);
    this.lots.set([]);
    this.movements.set([]);
    this.expiringLotsCount.set(0);
    if (!id) return;

    this.bodegaApi
      .listarPorSucursal(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          const active = list.filter((b) => b.activo);
          this.warehouses.set(active);
          if (active.length > 0) {
            this.onWarehouseChange(active[0].id);
          }
        },
        error: (err: unknown) =>
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las bodegas de la sucursal.')),
      });
  }

  protected onWarehouseChange(warehouseId: number | null): void {
    const id = warehouseId ? Number(warehouseId) : null;
    this.selectedWarehouseId.set(id);
    if (!id) return;
    this.refreshAllForWarehouse();
  }

  protected refreshAllForWarehouse(): void {
    if (!this.selectedWarehouseId()) return;
    this.loadStock(this.stockPage());
    this.loadExpiringBadgeCount();
    if (this.activeTab() === 'lotes') {
      this.loadLots(this.lotsPage());
    }
    if (this.activeTab() === 'kardex' && this.kardexProductId()) {
      this.loadMovements(this.movementsPage());
    }
  }

  protected applyStockFilters(): void {
    this.loadStock(0);
  }

  protected loadStock(page: number): void {
    const bodegaId = this.selectedWarehouseId();
    if (!bodegaId) return;
    this.stockLoading.set(true);
    this.error.set('');
    const mode = this.stockFilter();
    const soloConStock = mode === 'ALL' ? null : mode === 'WITH_STOCK';

    this.inventarioApi
      .consultarBodega(bodegaId, {
        q: this.stockQuery(),
        soloConStock,
        page,
        size: 15,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.stockItems.set(res.content);
          this.stockPage.set(res.number);
          this.stockTotalPages.set(res.totalPages);
          this.stockTotalElements.set(res.totalElements);
          this.stockLoading.set(false);
        },
        error: (err: unknown) => {
          this.stockLoading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las existencias de la bodega.'));
        },
      });
  }

  protected openKardexFor(item: StockItem): void {
    this.kardexProductId.set(item.productoId);
    this.activeTab.set('kardex');
    this.loadMovements(0);
  }

  protected onKardexProductChange(productId: number | null): void {
    this.kardexProductId.set(productId ? Number(productId) : null);
    if (this.kardexProductId()) {
      this.loadMovements(0);
    } else {
      this.movements.set([]);
    }
  }

  protected loadMovements(page: number): void {
    const bodegaId = this.selectedWarehouseId();
    const productoId = this.kardexProductId();
    if (!bodegaId || !productoId) return;
    this.movementsLoading.set(true);
    this.error.set('');

    this.inventarioApi
      .movimientos(productoId, bodegaId, page, 15)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.movements.set(res.content);
          this.movementsPage.set(res.number);
          this.movementsTotalPages.set(res.totalPages);
          this.movementsTotalElements.set(res.totalElements);
          this.movementsLoading.set(false);
        },
        error: (err: unknown) => {
          this.movementsLoading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar el Kardex del producto.'));
        },
      });
  }

  protected loadLots(page: number): void {
    const bodegaId = this.selectedWarehouseId();
    if (!bodegaId) return;
    this.lotsLoading.set(true);
    this.error.set('');

    this.inventarioApi
      .lotesBodega(bodegaId, {
        diasVencimiento: this.lotsDaysFilter(),
        soloDisponibles: this.lotsOnlyAvailable(),
        page,
        size: 15,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.lots.set(res.content);
          this.lotsPage.set(res.number);
          this.lotsTotalPages.set(res.totalPages);
          this.lotsTotalElements.set(res.totalElements);
          this.lotsLoading.set(false);
        },
        error: (err: unknown) => {
          this.lotsLoading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar los lotes de la bodega.'));
        },
      });
  }

  protected onLotsFilterChange(days: number | null): void {
    this.lotsDaysFilter.set(days);
    this.loadLots(0);
  }

  protected onLotsOnlyAvailableChange(value: boolean): void {
    this.lotsOnlyAvailable.set(value);
    this.loadLots(0);
  }

  protected openAdjustModal(prefill?: StockItem): void {
    if (!this.selectedWarehouseId()) return;
    this.adjustError.set('');
    this.adjustProductSearch.set('');
    const firstSimple = this.products().find((p) => !p.esCompuesto);
    this.adjustProductId = prefill && !prefill.esCompuesto ? prefill.productoId : (firstSimple?.id ?? null);
    this.adjustEntry = true;
    this.adjustQuantity = 1;
    this.adjustUnitCost = prefill ? Number(prefill.costoPromedio || 0) : 0;
    this.adjustObservation = '';
    this.adjustLotNumber = '';
    this.adjustMfgDate = '';
    this.adjustExpDate = '';
    this.adjustModalOpen.set(true);
  }

  protected openCompoundModal(item: StockItem, mode: 'ARMAR' | 'DESCOMPONER' = 'ARMAR'): void {
    const bodegaId = this.selectedWarehouseId();
    if (!bodegaId) return;
    this.compoundMode = mode;
    this.compoundQuantity = 1;
    this.compoundObservation = '';
    this.compoundError.set('');
    this.compoundAvailability.set(null);
    this.compoundModalOpen.set(true);
    this.compoundLoading.set(true);

    this.inventarioApi
      .disponibilidadCompuesto(item.productoId, bodegaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (info) => {
          this.compoundAvailability.set(info);
          this.compoundLoading.set(false);
          if (mode === 'ARMAR' && Number(info.maximoAdicionalArmable) <= 0 && Number(info.unidadesArmadas) > 0) {
            this.compoundMode = 'DESCOMPONER';
          }
        },
        error: (err: unknown) => {
          this.compoundLoading.set(false);
          this.compoundError.set(
            httpErrorMessage(err, 'No fue posible consultar la disponibilidad del producto compuesto.'),
          );
        },
      });
  }

  protected closeCompoundModal(): void {
    if (this.compoundSaving()) return;
    this.compoundModalOpen.set(false);
    this.compoundError.set('');
  }

  protected submitCompoundOperation(): void {
    const info = this.compoundAvailability();
    const bodegaId = this.selectedWarehouseId();
    if (!info || !bodegaId) return;

    const qty = Number(this.compoundQuantity);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
      this.compoundError.set('La cantidad debe ser un número entero mayor que cero.');
      return;
    }

    const maxAllowed =
      this.compoundMode === 'ARMAR'
        ? Number(info.maximoAdicionalArmable || 0)
        : Number(info.unidadesArmadas || 0);
    if (qty > maxAllowed) {
      this.compoundError.set(
        this.compoundMode === 'ARMAR'
          ? `Solo es posible armar hasta ${maxAllowed} unidades adicionales con el stock libre actual.`
          : `Solo hay ${maxAllowed} unidades armadas disponibles para liberar.`,
      );
      return;
    }

    this.compoundSaving.set(true);
    this.compoundError.set('');
    const payload = {
      bodegaId,
      cantidad: qty,
      observacion: this.compoundObservation.trim() || null,
    };
    const op$ =
      this.compoundMode === 'ARMAR'
        ? this.inventarioApi.armarCompuesto(info.productoId, payload)
        : this.inventarioApi.descomponerCompuesto(info.productoId, payload);

    op$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.compoundSaving.set(false);
        this.compoundModalOpen.set(false);
        this.notice.set(
          this.compoundMode === 'ARMAR'
            ? `Se armaron ${this.qty(res.cantidad)} unidades de ${res.sku} · ${res.descripcion}. Total armado: ${this.qty(res.unidadesArmadasResultantes)}.`
            : `Se liberaron ${this.qty(res.cantidad)} unidades de ${res.sku} · ${res.descripcion}. Sus componentes volvieron a inventario libre. Total armado restante: ${this.qty(res.unidadesArmadasResultantes)}.`,
        );
        this.refreshAllForWarehouse();
      },
      error: (err: unknown) => {
        this.compoundSaving.set(false);
        this.compoundError.set(
          httpErrorMessage(
            err,
            this.compoundMode === 'ARMAR'
              ? 'No fue posible armar unidades del producto compuesto.'
              : 'No fue posible liberar unidades del producto compuesto.',
          ),
        );
      },
    });
  }

  protected closeAdjustModal(): void {
    if (this.adjustSaving()) return;
    this.adjustModalOpen.set(false);
    this.adjustError.set('');
  }

  protected submitAdjustment(): void {
    const bodegaId = this.selectedWarehouseId();
    if (!bodegaId || !this.adjustProductId) {
      this.adjustError.set('Selecciona un producto y una bodega activa.');
      return;
    }
    const qty = Number(this.adjustQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      this.adjustError.set('La cantidad debe ser mayor que cero.');
      return;
    }
    if (this.adjustEntry && (this.adjustUnitCost === null || Number(this.adjustUnitCost) < 0)) {
      this.adjustError.set('El costo unitario es obligatorio y no puede ser negativo para entradas.');
      return;
    }
    if (this.requiresLotFields && (!this.adjustLotNumber.trim() || !this.adjustExpDate)) {
      this.adjustError.set('Este producto controla vencimiento: ingresa número de lote y fecha de vencimiento.');
      return;
    }

    this.adjustSaving.set(true);
    this.adjustError.set('');

    this.inventarioApi
      .ajustar({
        productoId: Number(this.adjustProductId),
        bodegaId,
        cantidad: qty,
        entrada: this.adjustEntry,
        costoUnitario: this.adjustEntry ? Number(this.adjustUnitCost ?? 0) : null,
        observacion: this.adjustObservation.trim() || null,
        numeroLote: this.requiresLotFields ? this.adjustLotNumber.trim() : null,
        fechaFabricacion: this.requiresLotFields && this.adjustMfgDate ? this.adjustMfgDate : null,
        fechaVencimiento: this.requiresLotFields ? this.adjustExpDate : null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.adjustSaving.set(false);
          this.adjustModalOpen.set(false);
          this.notice.set(
            `Ajuste registrado para ${updated.descripcion || updated.sku || '#' + updated.productoId}. Nuevo saldo disponible: ${this.qty(updated.disponible)}.`,
          );
          this.refreshAllForWarehouse();
        },
        error: (err: unknown) => {
          this.adjustSaving.set(false);
          this.adjustError.set(httpErrorMessage(err, 'No fue posible registrar el ajuste de inventario.'));
        },
      });
  }

  protected money(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  }

  protected qty(value: number | string | null | undefined): string {
    const n = Number(value || 0);
    return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/\.?0+$/, '');
  }

  private loadInitialContext(): void {
    const empresaId = this.authSession.session()?.idUser ?? 1;
    this.loadingContext.set(true);
    this.error.set('');

    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const activeBranches = page.content.filter((s) => s.activo);
          this.branches.set(activeBranches);
          this.loadingContext.set(false);
          if (activeBranches.length > 0) {
            this.onBranchChange(activeBranches[0].id);
          }
        },
        error: (err: unknown) => {
          this.loadingContext.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las sucursales de la empresa.'));
        },
      });

    this.productoApi
      .listar({ page: 0, size: 200, activo: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.products.set(page.content),
        error: () => {
          // Non-blocking: user can still view existing warehouse stock.
        },
      });
  }

  private loadExpiringBadgeCount(): void {
    const bodegaId = this.selectedWarehouseId();
    if (!bodegaId) return;
    this.inventarioApi
      .lotesBodega(bodegaId, { diasVencimiento: 30, soloDisponibles: true, page: 0, size: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.expiringLotsCount.set(res.totalElements),
        error: () => this.expiringLotsCount.set(0),
      });
  }
}
