import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable, switchMap } from 'rxjs';
import { AuthSession } from '../../core/services/auth-session';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { BodegaApi } from '../administracion/bodegas/bodega-api';
import { Bodega } from '../administracion/bodegas/bodega.model';
import { CompraApi } from '../compras/compra-api';
import { CompraDetalle, CompraResumen } from '../compras/compra.model';
import { CashSession, SaleResponse, SaleSummary } from '../ventas/models/pos.models';
import { PosApi } from '../ventas/services/pos-api';
import { DevolucionApi } from './devolucion-api';
import {
  DevolucionCompra,
  DevolucionVenta,
  EstadoProductoDevolucion,
  PRODUCT_RETURN_STATES,
} from './devolucion.model';

interface SaleReturnLineDraft {
  detalleVentaId: number;
  sku: string;
  descripcion: string;
  cantidadVendida: number;
  valorUnitarioEfectivo: number;
  cantidadDevolver: number;
  estadoProducto: EstadoProductoDevolucion;
  reintegrarInventario: boolean;
}

interface PurchaseReturnLineDraft {
  detalleCompraId: number;
  sku: string;
  descripcion: string;
  cantidadComprada: number;
  costoUnitarioEfectivo: number;
  cantidadDevolver: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, FormsModule, ConfirmDialog],
  selector: 'app-devoluciones-page',
  styleUrl: './devoluciones-page.scss',
  templateUrl: './devoluciones-page.html',
})
export class DevolucionesPage implements OnInit {
  private readonly api = inject(DevolucionApi);
  private readonly posApi = inject(PosApi);
  private readonly compraApi = inject(CompraApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly authSession = inject(AuthSession);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly productStates = PRODUCT_RETURN_STATES;
  protected readonly activeTab = signal<'VENTAS' | 'COMPRAS'>('VENTAS');
  protected readonly canAccessPurchases = this.authSession.hasModulePermission('/compras');

  // Lists state
  protected readonly saleReturns = signal<DevolucionVenta[]>([]);
  protected readonly salePage = signal(0);
  protected readonly saleTotalPages = signal(0);
  protected readonly purchaseReturns = signal<DevolucionCompra[]>([]);
  protected readonly purchasePage = signal(0);
  protected readonly purchaseTotalPages = signal(0);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // Open cash session (for sale return refunds)
  protected readonly openCashSession = signal<CashSession | null>(null);

  // Selected details & cancel/process targets
  protected readonly detailSale = signal<DevolucionVenta | null>(null);
  protected readonly detailPurchase = signal<DevolucionCompra | null>(null);
  protected readonly processPurchaseTarget = signal<DevolucionCompra | null>(null);
  protected readonly processWarehouses = signal<Bodega[]>([]);
  protected processPurchaseBodegaId: number | null = null;
  protected processPurchaseAdjustCxp = true;
  protected readonly cancelTarget = signal<{ kind: 'VENTA' | 'COMPRA'; id: number; ref: string } | null>(null);

  // Full-page creation workspace
  protected readonly creatingMode = signal<'NONE' | 'VENTA' | 'COMPRA'>('NONE');

  // Sale return form
  protected readonly paidSales = signal<SaleSummary[]>([]);
  protected readonly selectedSale = signal<SaleResponse | null>(null);
  protected selectedSaleId: number | null = null;
  protected saleMotivo = '';
  protected saleLines: SaleReturnLineDraft[] = [];
  protected saleProcessNow = true;
  protected saleRefundCash = true;

  // Purchase return form
  protected readonly postedPurchases = signal<CompraResumen[]>([]);
  protected readonly selectedPurchase = signal<CompraDetalle | null>(null);
  protected readonly purchaseWarehouses = signal<Bodega[]>([]);
  protected selectedPurchaseId: number | null = null;
  protected purchaseMotivo = '';
  protected purchaseLines: PurchaseReturnLineDraft[] = [];
  protected purchaseProcessNow = true;
  protected purchaseBodegaId: number | null = null;
  protected purchaseAdjustCxp = true;

  ngOnInit(): void {
    this.loadOpenCashSession();
    this.loadSaleReturns(0);
    if (this.canAccessPurchases) {
      this.loadPurchaseReturns(0);
    }

    const ventaIdParam = Number(this.route.snapshot.queryParamMap.get('ventaId'));
    if (Number.isInteger(ventaIdParam) && ventaIdParam > 0) {
      this.openCreateSale(ventaIdParam);
    }
  }

  protected switchTab(tab: 'VENTAS' | 'COMPRAS'): void {
    this.activeTab.set(tab);
    this.detailSale.set(null);
    this.detailPurchase.set(null);
    this.processPurchaseTarget.set(null);
    this.error.set('');
  }

  protected loadSaleReturns(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listarVentas(targetPage, 15)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.saleReturns.set(res.content);
          this.salePage.set(res.number);
          this.saleTotalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las devoluciones de venta.'));
        },
      });
  }

  protected loadPurchaseReturns(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listarCompras(targetPage, 15)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.purchaseReturns.set(res.content);
          this.purchasePage.set(res.number);
          this.purchaseTotalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las devoluciones de compra.'));
        },
      });
  }

  // ---- Create Sale Return ----
  protected openCreateSale(preselectSaleId?: number): void {
    this.activeTab.set('VENTAS');
    this.creatingMode.set('VENTA');
    this.detailSale.set(null);
    this.selectedSale.set(null);
    this.selectedSaleId = preselectSaleId ?? null;
    this.saleMotivo = '';
    this.saleLines = [];
    this.saleProcessNow = true;
    this.saleRefundCash = Boolean(this.openCashSession());
    this.error.set('');
    this.notice.set('');

    this.posApi
      .sales({ estado: 'PAGADA', page: 0, size: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.paidSales.set(res.content),
        error: () => {},
      });

    if (preselectSaleId) {
      this.onSelectSale(preselectSaleId);
    }
  }

  protected onSelectSale(saleId: number | null): void {
    this.selectedSaleId = saleId;
    this.selectedSale.set(null);
    this.saleLines = [];
    if (!saleId) return;

    this.loading.set(true);
    this.error.set('');
    this.posApi
      .saleById(saleId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (sale) => {
          this.selectedSale.set(sale);
          this.saleLines = sale.lineas
            .filter((l) => l.id !== null)
            .map((l) => {
              const qty = Number(l.cantidad);
              const total = Number(l.total);
              const unit = Number(l.precioUnitario);
              return {
                detalleVentaId: Number(l.id),
                sku: l.sku,
                descripcion: l.descripcion,
                cantidadVendida: qty,
                valorUnitarioEfectivo: qty > 0 ? Number((total / qty).toFixed(4)) : unit,
                cantidadDevolver: 0,
                estadoProducto: 'VENDIBLE',
                reintegrarInventario: true,
              };
            });
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible cargar las líneas de la venta.'));
        },
      });
  }

  protected onSaleProductStateChange(line: SaleReturnLineDraft): void {
    line.reintegrarInventario = line.estadoProducto === 'VENDIBLE';
  }

  protected saleDraftTotal(): number {
    return this.saleLines.reduce(
      (sum, l) => sum + (l.cantidadDevolver > 0 ? Number((l.cantidadDevolver * l.valorUnitarioEfectivo).toFixed(2)) : 0),
      0,
    );
  }

  protected submitSaleReturn(): void {
    if (!this.selectedSaleId) {
      this.error.set('Selecciona una venta pagada.');
      return;
    }
    if (!this.saleMotivo.trim()) {
      this.error.set('Ingresa el motivo de la devolución.');
      return;
    }
    const chosen = this.saleLines.filter((l) => Number(l.cantidadDevolver) > 0);
    if (!chosen.length) {
      this.error.set('Indica la cantidad a devolver en al menos un producto.');
      return;
    }
    for (const l of chosen) {
      if (l.cantidadDevolver > l.cantidadVendida) {
        this.error.set(`La cantidad de ${l.descripcion} supera lo vendido (${l.cantidadVendida}).`);
        return;
      }
    }
    if (this.saleProcessNow && this.saleRefundCash && !this.openCashSession()) {
      this.error.set('No hay una sesión de caja abierta para reintegrar efectivo. Desmarca la opción de efectivo o abre caja.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const request = {
      facturaVentaId: this.selectedSaleId,
      motivo: this.saleMotivo.trim(),
      lineas: chosen.map((l) => {
        const qty = Number(l.cantidadDevolver);
        return {
          detalleVentaId: l.detalleVentaId,
          cantidad: qty,
          valorUnitario: l.valorUnitarioEfectivo,
          valorTotal: Number((qty * l.valorUnitarioEfectivo).toFixed(2)),
          reintegrarInventario: l.estadoProducto === 'VENDIBLE' && l.reintegrarInventario,
          estadoProducto: l.estadoProducto,
        };
      }),
    };

    const obs$ = this.saleProcessNow
      ? this.api.registrarVenta(request).pipe(
          switchMap((draft) =>
            this.api.procesarVenta(draft.id, {
              cajaSesionId: this.saleRefundCash ? (this.openCashSession()?.id ?? null) : null,
              reintegrarEfectivoCaja: this.saleRefundCash,
            }),
          ),
        )
      : this.api.registrarVenta(request);

    obs$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.creatingMode.set('NONE');
        this.notice.set(
          saved.estado === 'PROCESADA'
            ? `Devolución de venta #${saved.id} procesada. Inventario y caja actualizados.`
            : `Borrador de devolución de venta #${saved.id} registrado.`,
        );
        this.loadSaleReturns(0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible completar la devolución de venta.'));
      },
    });
  }

  protected processExistingSaleReturn(dev: DevolucionVenta, refundCash: boolean): void {
    if (this.saving()) return;
    if (refundCash && !this.openCashSession()) {
      this.error.set('No hay una sesión de caja abierta para reintegrar efectivo.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.api
      .procesarVenta(dev.id, {
        cajaSesionId: refundCash ? (this.openCashSession()?.id ?? null) : null,
        reintegrarEfectivoCaja: refundCash,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (processed) => {
          this.saving.set(false);
          this.notice.set(`Devolución de venta #${processed.id} procesada correctamente.`);
          this.detailSale.set(processed);
          this.loadSaleReturns(this.salePage());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible procesar la devolución de venta.'));
        },
      });
  }

  // ---- Create Purchase Return ----
  protected openCreatePurchase(): void {
    this.activeTab.set('COMPRAS');
    this.creatingMode.set('COMPRA');
    this.detailPurchase.set(null);
    this.selectedPurchase.set(null);
    this.selectedPurchaseId = null;
    this.purchaseMotivo = '';
    this.purchaseLines = [];
    this.purchaseWarehouses.set([]);
    this.purchaseBodegaId = null;
    this.purchaseProcessNow = true;
    this.purchaseAdjustCxp = true;
    this.error.set('');
    this.notice.set('');

    this.compraApi
      .listar({ estado: 'CONTABILIZADA', page: 0, size: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.postedPurchases.set(res.content),
        error: () => {},
      });
  }

  protected onSelectPurchase(compraId: number | null): void {
    this.selectedPurchaseId = compraId;
    this.selectedPurchase.set(null);
    this.purchaseLines = [];
    this.purchaseWarehouses.set([]);
    this.purchaseBodegaId = null;
    if (!compraId) return;

    this.loading.set(true);
    this.error.set('');
    this.compraApi
      .consultar(compraId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (compra) => {
          this.selectedPurchase.set(compra);
          this.purchaseLines = compra.lineas.map((l) => {
            const qty = Number(l.cantidadPresentacion);
            const total = Number(l.total);
            const unitCost = Number(l.costoUnitarioBase);
            return {
              detalleCompraId: l.id,
              sku: l.sku,
              descripcion: l.descripcion,
              cantidadComprada: qty,
              costoUnitarioEfectivo: qty > 0 ? Number((total / qty).toFixed(4)) : unitCost,
              cantidadDevolver: 0,
            };
          });
          this.loading.set(false);

          this.bodegaApi
            .listarPorSucursal(compra.sucursalId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (bodegas) => {
                const active = bodegas.filter((b) => b.activo);
                this.purchaseWarehouses.set(active);
                this.purchaseBodegaId = active[0]?.id ?? null;
              },
              error: () => {},
            });
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible cargar las líneas de la compra.'));
        },
      });
  }

  protected purchaseDraftTotal(): number {
    return this.purchaseLines.reduce(
      (sum, l) => sum + (l.cantidadDevolver > 0 ? Number((l.cantidadDevolver * l.costoUnitarioEfectivo).toFixed(2)) : 0),
      0,
    );
  }

  protected submitPurchaseReturn(): void {
    if (!this.selectedPurchaseId) {
      this.error.set('Selecciona una compra contabilizada.');
      return;
    }
    if (!this.purchaseMotivo.trim()) {
      this.error.set('Ingresa el motivo de la devolución al proveedor.');
      return;
    }
    const chosen = this.purchaseLines.filter((l) => Number(l.cantidadDevolver) > 0);
    if (!chosen.length) {
      this.error.set('Indica la cantidad a devolver en al menos un producto.');
      return;
    }
    for (const l of chosen) {
      if (l.cantidadDevolver > l.cantidadComprada) {
        this.error.set(`La cantidad de ${l.descripcion} supera lo comprado (${l.cantidadComprada}).`);
        return;
      }
    }
    if (this.purchaseProcessNow && !this.purchaseBodegaId) {
      this.error.set('Selecciona la bodega de salida para procesar la devolución.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const request = {
      facturaCompraId: this.selectedPurchaseId,
      motivo: this.purchaseMotivo.trim(),
      lineas: chosen.map((l) => {
        const qty = Number(l.cantidadDevolver);
        return {
          detalleCompraId: l.detalleCompraId,
          cantidad: qty,
          costoUnitario: l.costoUnitarioEfectivo,
          valorTotal: Number((qty * l.costoUnitarioEfectivo).toFixed(2)),
        };
      }),
    };

    const obs$ = this.purchaseProcessNow
      ? this.api.registrarCompra(request).pipe(
          switchMap((draft) =>
            this.api.procesarCompra(draft.id, {
              bodegaId: Number(this.purchaseBodegaId),
              ajustarCuentaPorPagar: this.purchaseAdjustCxp,
            }),
          ),
        )
      : this.api.registrarCompra(request);

    obs$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.creatingMode.set('NONE');
        this.notice.set(
          saved.estado === 'PROCESADA'
            ? `Devolución de compra #${saved.id} procesada. Stock descontado y CxP actualizada.`
            : `Borrador de devolución de compra #${saved.id} registrado.`,
        );
        this.loadPurchaseReturns(0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible completar la devolución de compra.'));
      },
    });
  }

  protected openProcessPurchase(dev: DevolucionCompra): void {
    this.processPurchaseTarget.set(dev);
    this.processPurchaseBodegaId = null;
    this.processPurchaseAdjustCxp = true;
    this.processWarehouses.set([]);
    this.error.set('');

    this.compraApi
      .consultar(dev.facturaCompraId)
      .pipe(
        switchMap((compra) => this.bodegaApi.listarPorSucursal(compra.sucursalId)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (bodegas) => {
          const active = bodegas.filter((b) => b.activo);
          this.processWarehouses.set(active);
          this.processPurchaseBodegaId = active[0]?.id ?? null;
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No fue posible cargar las bodegas de la compra.'));
        },
      });
  }

  protected confirmProcessPurchase(): void {
    const target = this.processPurchaseTarget();
    if (!target || !this.processPurchaseBodegaId || this.saving()) {
      if (!this.processPurchaseBodegaId) this.error.set('Selecciona una bodega de salida.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.api
      .procesarCompra(target.id, {
        bodegaId: Number(this.processPurchaseBodegaId),
        ajustarCuentaPorPagar: this.processPurchaseAdjustCxp,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (processed) => {
          this.saving.set(false);
          this.processPurchaseTarget.set(null);
          this.notice.set(`Devolución de compra #${processed.id} procesada correctamente.`);
          this.loadPurchaseReturns(this.purchasePage());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible procesar la devolución de compra.'));
        },
      });
  }

  protected confirmCancel(): void {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.error.set('');

    const req$: Observable<unknown> =
      target.kind === 'VENTA' ? this.api.anularVenta(target.id) : this.api.anularCompra(target.id);
    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelTarget.set(null);
        this.notice.set(`Borrador de devolución #${target.id} anulado.`);
        if (target.kind === 'VENTA') {
          this.detailSale.set(null);
          this.loadSaleReturns(this.salePage());
        } else {
          this.detailPurchase.set(null);
          this.loadPurchaseReturns(this.purchasePage());
        }
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.cancelTarget.set(null);
        this.error.set(httpErrorMessage(err, 'No fue posible anular la devolución.'));
      },
    });
  }

  protected closeCreate(): void {
    if (this.saving()) return;
    this.creatingMode.set('NONE');
    this.error.set('');
  }

  private loadOpenCashSession(): void {
    this.posApi
      .currentOpenSession()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (session) => this.openCashSession.set(session),
        error: () => this.openCashSession.set(null),
      });
  }
}
