import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthSession } from '../../core/services/auth-session';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { BodegaApi } from '../administracion/bodegas/bodega-api';
import { Bodega } from '../administracion/bodegas/bodega.model';
import { SucursalApi } from '../administracion/sucursales/sucursal-api';
import { Sucursal } from '../administracion/sucursales/sucursal.model';
import { ProveedorApi } from '../proveedores/proveedor-api';
import { Proveedor } from '../proveedores/proveedor.model';
import { ProductoApi } from '../catalogos/productos/producto-api';
import { PresentacionProducto } from '../catalogos/productos/producto.model';
import { CompraApi } from './compra-api';
import {
  CompraDetalle,
  CompraLoteRequest,
  CompraResumen,
  ImportacionFacturaXml,
} from './compra.model';
import {
  ProductSearchPicker,
  SelectedProductSummary,
} from './components/product-search-picker/product-search-picker';

export interface DraftLine {
  rowId: number;
  productoId: number | null;
  selectedProduct: SelectedProductSummary | null;
  presentacionId: number | null;
  cantidad: number;
  costoUnitario: number;
  descuento: number;
  xmlNumeroLinea?: string;
  xmlLabel?: string;
  xmlCode?: string | null;
  xmlCodeEstandar?: string | null;
  matchMethod?: string;
}

interface PostLotDraft {
  detalleCompraId: number;
  sku: string;
  descripcion: string;
  numeroLote: string;
  fechaFabricacion: string;
  fechaVencimiento: string;
}

type LineFilterMode = 'ALL' | 'PENDING' | 'MATCHED';

@Component({
  selector: 'app-compra-page',
  imports: [FormsModule, ConfirmDialog, ProductSearchPicker],
  templateUrl: './compra-page.html',
  styleUrl: './compra-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompraPage implements OnInit {
  private readonly compraApi = inject(CompraApi);
  private readonly productoApi = inject(ProductoApi);
  private readonly proveedorApi = inject(ProveedorApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<CompraResumen[]>([]);
  protected readonly branches = signal<Sucursal[]>([]);
  protected readonly suppliers = signal<Proveedor[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly importingXml = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // List filters
  protected readonly q = signal('');
  protected readonly estado = signal('');
  protected readonly filterSupplierId = signal<number | null>(null);
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  // Full-page draft workspace (manual or prefilled from DIAN XML/ZIP)
  protected readonly draftOpen = signal(false);
  protected readonly xmlPreview = signal<ImportacionFacturaXml | null>(null);
  protected readonly lineFilter = signal<LineFilterMode>('ALL');
  protected editingCompraId: number | null = null;
  protected draftSucursalId: number | null = null;
  protected draftProveedorId: number | null = null;
  protected draftNumeroFactura = '';
  protected draftFechaEmision = todayIso();
  protected draftObservacion = '';
  protected readonly draftLinesPresentations = signal<Record<number, PresentacionProducto[]>>({});
  private readonly loadedPresentationIds = new Set<number>();
  protected draftLines: DraftLine[] = [];
  protected rememberSupplierCodes = true;
  private nextRowId = 1;

  // Detail modal (lightweight read-only view)
  protected readonly detailCompra = signal<CompraDetalle | null>(null);

  // Contabilizar modal
  protected readonly postTarget = signal<CompraDetalle | null>(null);
  protected readonly postWarehouses = signal<Bodega[]>([]);
  protected postBodegaId: number | null = null;
  protected postLots: PostLotDraft[] = [];

  // Anular confirm
  protected readonly cancelTarget = signal<CompraResumen | null>(null);

  protected get matchedLinesCount(): number {
    return this.draftLines.filter((l) => l.productoId !== null).length;
  }

  protected get pendingLinesCount(): number {
    return this.draftLines.length - this.matchedLinesCount;
  }

  protected get visibleDraftLines(): DraftLine[] {
    const mode = this.lineFilter();
    if (mode === 'PENDING') return this.draftLines.filter((l) => l.productoId === null);
    if (mode === 'MATCHED') return this.draftLines.filter((l) => l.productoId !== null);
    return this.draftLines;
  }

  protected get draftEstimatedSubtotal(): number {
    return this.draftLines.reduce(
      (sum, line) =>
        sum +
        Math.max(
          0,
          (Number(line.cantidad) || 0) * (Number(line.costoUnitario) || 0) - (Number(line.descuento) || 0),
        ),
      0,
    );
  }

  ngOnInit(): void {
    const empresaId = this.empresaId();
    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.branches.set(res.content.filter((s) => s.activo)), error: () => {} });
    this.proveedorApi
      .listar({ activo: true, page: 0, size: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.suppliers.set(res.content), error: () => {} });
    this.load(0);
  }

  protected load(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    this.compraApi
      .listar({
        q: this.q(),
        estado: this.estado() || undefined,
        proveedorId: this.filterSupplierId(),
        desde: this.desde() || undefined,
        hasta: this.hasta() || undefined,
        page: targetPage,
        size: 15,
      })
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
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las facturas de compra.'));
        },
      });
  }

  protected openNewDraft(): void {
    this.editingCompraId = null;
    this.xmlPreview.set(null);
    this.lineFilter.set('ALL');
    this.draftSucursalId = this.branches()[0]?.id ?? null;
    this.draftProveedorId = this.suppliers()[0]?.id ?? null;
    this.draftNumeroFactura = '';
    this.draftFechaEmision = todayIso();
    this.draftObservacion = '';
    this.draftLines = [this.emptyLine()];
    this.error.set('');
    this.notice.set('');
    this.draftOpen.set(true);
  }

  protected openEditDraft(summary: CompraResumen): void {
    if (summary.estado !== 'BORRADOR') return;
    this.error.set('');
    this.compraApi
      .consultar(summary.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.editingCompraId = detail.id;
          this.xmlPreview.set(null);
          this.lineFilter.set('ALL');
          this.draftSucursalId = detail.sucursalId;
          this.draftProveedorId = detail.proveedorId;
          this.draftNumeroFactura = detail.numeroFactura;
          this.draftFechaEmision = detail.fechaEmision;
          this.draftObservacion = '';
          this.draftLines = detail.lineas.map((l) => ({
            rowId: this.nextRowId++,
            productoId: l.productoId,
            selectedProduct: { id: l.productoId, sku: l.sku, descripcion: l.descripcion },
            presentacionId: null,
            cantidad: Number(l.cantidadPresentacion || 1),
            costoUnitario: Number(l.costoUnitarioBase || 0),
            descuento: Number(l.descuento || 0),
          }));
          if (!this.draftLines.length) this.draftLines = [this.emptyLine()];
          this.draftLines.forEach((l) => {
            if (l.productoId) this.ensurePresentationsLoaded(l.productoId);
          });
          this.draftOpen.set(true);
        },
        error: (err: unknown) =>
          this.error.set(httpErrorMessage(err, 'No fue posible cargar el borrador de la compra.')),
      });
  }

  protected onXmlFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.importingXml.set(true);
    this.error.set('');
    this.notice.set('');

    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    const request$ = isPdf ? this.compraApi.importarPdf(file) : this.compraApi.importarXml(file);

    request$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (parsed) => {
          this.importingXml.set(false);
          this.editingCompraId = null;
          this.xmlPreview.set(parsed);
          this.lineFilter.set('ALL');
          this.draftSucursalId = this.branches()[0]?.id ?? null;
          this.draftProveedorId = parsed.proveedorIdSugerido ?? null;
          this.draftNumeroFactura = parsed.numeroFactura || '';
          this.draftFechaEmision = parsed.fechaEmision || todayIso();
          this.draftObservacion = parsed.cufe
            ? `Importada desde ${parsed.nombreArchivo} · CUFE: ${parsed.cufe}`
            : `Importada desde ${parsed.nombreArchivo}`;
          this.draftLines = parsed.lineas.map((l) => ({
            rowId: this.nextRowId++,
            productoId: l.productoIdSugerido,
            selectedProduct: l.productoIdSugerido
              ? {
                  id: l.productoIdSugerido,
                  sku: l.skuSugerido || '#' + l.productoIdSugerido,
                  descripcion: l.descripcionSugerida || l.descripcionXml,
                }
              : null,
            presentacionId: l.presentacionIdSugerida,
            cantidad: Number(l.cantidad || 1),
            costoUnitario: roundCost(Number(l.costoUnitario || 0)),
            descuento: Number(l.descuento || 0),
            xmlNumeroLinea: l.numeroLinea,
            xmlLabel: l.descripcionXml,
            xmlCode: l.codigoExterno || l.codigoEstandar,
            xmlCodeEstandar: l.codigoEstandar,
            matchMethod: l.metodoEmparejamiento,
          }));
          if (!this.draftLines.length) this.draftLines = [this.emptyLine()];
          this.draftLines.forEach((l) => {
            if (l.productoId) this.ensurePresentationsLoaded(l.productoId);
          });
          this.draftOpen.set(true);
        },
        error: (err: unknown) => {
          this.importingXml.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible leer la factura electrónica XML/ZIP.'));
        },
      });
  }

  protected onLineProductSelected(line: DraftLine, product: SelectedProductSummary | null): void {
    const changed = line.productoId !== (product?.id ?? null);
    line.selectedProduct = product;
    line.productoId = product?.id ?? null;
    if (changed) {
      line.presentacionId = null;
    }
    if (product?.id) {
      this.ensurePresentationsLoaded(product.id);
    }
    if (product && line.matchMethod === 'NO_ENCONTRADO') {
      line.matchMethod = 'MANUAL';
    } else if (!product && line.xmlLabel) {
      line.matchMethod = 'NO_ENCONTRADO';
    }
    this.draftLines = [...this.draftLines];
  }

  protected purchasePresentationsFor(productoId: number | null): PresentacionProducto[] {
    if (!productoId) return [];
    return this.draftLinesPresentations()[productoId] ?? [];
  }

  protected lineBaseQuantity(line: DraftLine): number {
    const factor = this.lineFactor(line);
    return Number((Number(line.cantidad || 0) * factor).toFixed(3));
  }

  protected lineFactor(line: DraftLine): number {
    if (!line.productoId || !line.presentacionId) return 1;
    const match = this.purchasePresentationsFor(line.productoId).find((p) => p.id === line.presentacionId);
    return match ? Number(match.factorABase || 1) : 1;
  }

  private ensurePresentationsLoaded(productoId: number): void {
    if (this.loadedPresentationIds.has(productoId)) return;
    this.loadedPresentationIds.add(productoId);
    this.productoApi
      .consultar(productoId)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((producto) => {
        if (!producto) {
          this.loadedPresentationIds.delete(productoId);
          return;
        }
        const active = (producto.presentaciones ?? []).filter((p) => p.activo && p.permiteCompra);
        this.draftLinesPresentations.update((current) => ({
          ...current,
          [productoId]: active,
        }));
      });
  }

  protected onDraftSupplierChange(supplierId: number | null): void {
    this.draftProveedorId = supplierId;
    if (!supplierId || !this.xmlPreview()) return;
    const pending = this.draftLines.filter((l) => !l.productoId && (l.xmlCode || l.xmlLabel));
    if (!pending.length) return;

    this.proveedorApi
      .sugerirHomologacionesXml(
        Number(supplierId),
        pending.map((l) => ({
          numeroLinea: String(l.rowId),
          codigoExterno: l.xmlCode ?? null,
          codigoEstandar: l.xmlCodeEstandar ?? null,
          descripcionXml: l.xmlLabel ?? null,
        })),
      )
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((suggestions) => {
        if (!suggestions.length) return;
        const byRow = new Map(suggestions.map((s) => [Number(s.numeroLinea), s]));
        let matchedNow = 0;
        this.draftLines = this.draftLines.map((line) => {
          const hit = byRow.get(line.rowId);
          if (!hit || !hit.productoIdSugerido) return line;
          matchedNow++;
          this.ensurePresentationsLoaded(hit.productoIdSugerido);
          return {
            ...line,
            productoId: hit.productoIdSugerido,
            selectedProduct: {
              id: hit.productoIdSugerido,
              sku: hit.skuSugerido || '#' + hit.productoIdSugerido,
              descripcion: hit.descripcionSugerida || line.xmlLabel || '',
            },
            presentacionId: hit.presentacionIdSugerida,
            matchMethod: hit.metodoEmparejamiento,
          };
        });
        if (matchedNow > 0) {
          this.notice.set(
            `Se emparejaron automáticamente ${matchedNow} ${matchedNow === 1 ? 'línea' : 'líneas'} con las homologaciones guardadas del proveedor.`,
          );
        }
      });
  }

  protected matchMethodLabel(method?: string): string {
    switch (method) {
      case 'ALIAS_CODIGO_PROVEEDOR':
        return 'Aprendido · código';
      case 'ALIAS_DESCRIPCION_XML':
        return 'Aprendido · descripción';
      case 'CODIGO_PROVEEDOR':
        return 'Código proveedor';
      case 'CODIGO_BARRAS':
        return 'Código de barras';
      case 'SKU':
        return 'SKU interno';
      case 'MANUAL':
        return 'Manual';
      default:
        return method || '';
    }
  }

  protected quickCreateSupplierFromXml(): void {
    const xml = this.xmlPreview();
    if (!xml || !xml.proveedorNombre || this.saving()) return;
    this.saving.set(true);
    this.error.set('');

    this.proveedorApi
      .crear({
        tipoDocumento: 'NIT',
        numeroDocumento: xml.proveedorNit,
        razonSocial: xml.proveedorNombre,
        nombreComercial: xml.proveedorNombre,
        contacto: null,
        correo: xml.proveedorCorreo,
        telefono: xml.proveedorTelefono,
        direccion: xml.proveedorDireccion,
        plazoPagoDias: 30,
        activo: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.suppliers.set([...this.suppliers(), created]);
          this.draftProveedorId = created.id;
          this.notice.set(`Proveedor “${created.razonSocial}” creado y seleccionado automáticamente.`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible crear el proveedor desde el XML.'));
        },
      });
  }

  protected addDraftLine(): void {
    this.lineFilter.set('ALL');
    this.draftLines = [...this.draftLines, this.emptyLine()];
  }

  protected removeDraftLine(rowId: number): void {
    if (this.draftLines.length <= 1) return;
    this.draftLines = this.draftLines.filter((l) => l.rowId !== rowId);
  }

  protected closeDraft(): void {
    if (this.saving()) return;
    this.draftOpen.set(false);
    this.xmlPreview.set(null);
    this.error.set('');
  }

  protected submitDraft(): void {
    if (!this.draftSucursalId || !this.draftProveedorId || !this.draftNumeroFactura.trim()) {
      this.error.set('Sucursal, proveedor y número de factura son obligatorios.');
      return;
    }
    if (this.pendingLinesCount > 0) {
      this.lineFilter.set('PENDING');
      this.error.set(
        `Aún faltan ${this.pendingLinesCount} líneas por emparejar con un producto de tu catálogo.`,
      );
      return;
    }
    const invalidLine = this.draftLines.find(
      (l) => !l.productoId || !Number.isFinite(Number(l.cantidad)) || Number(l.cantidad) <= 0 || Number(l.costoUnitario) < 0,
    );
    if (invalidLine) {
      this.error.set('Todas las líneas deben tener producto, cantidad positiva y costo válido.');
      return;
    }

    this.saving.set(true);
    this.error.set('');

    const payload = {
      empresaId: this.empresaId(),
      sucursalId: Number(this.draftSucursalId),
      proveedorId: Number(this.draftProveedorId),
      numeroFactura: this.draftNumeroFactura.trim(),
      fechaEmision: this.draftFechaEmision || todayIso(),
      fechaEntrega: null,
      observacion: this.draftObservacion.trim() || null,
      lineas: this.draftLines.map((l) => ({
        productoId: Number(l.productoId),
        presentacionId: l.presentacionId,
        cantidad: Number(l.cantidad),
        costoUnitarioPresentacion: Number(l.costoUnitario),
        descuento: Math.max(0, Number(l.descuento) || 0),
      })),
    };

    const req$ = this.editingCompraId
      ? this.compraApi.actualizarBorrador(this.editingCompraId, payload)
      : this.compraApi.crearBorrador(payload);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        const finalize = (learnedCount: number) => {
          this.saving.set(false);
          this.draftOpen.set(false);
          this.xmlPreview.set(null);
          const learnedSuffix =
            learnedCount > 0
              ? ` Se recordaron ${learnedCount} ${learnedCount === 1 ? 'equivalencia XML' : 'equivalencias XML'} del proveedor.`
              : '';
          this.notice.set(
            `Borrador de compra ${saved.numeroFactura} guardado (${this.money(saved.total)}).${learnedSuffix} Ya puedes contabilizarlo para ingresar inventario.`,
          );
          this.load(0);
        };

        if (this.xmlPreview() && this.rememberSupplierCodes && this.draftProveedorId) {
          const toLearn = this.draftLines.filter(
            (l) =>
              l.productoId &&
              (l.xmlCode || l.xmlLabel) &&
              l.matchMethod !== 'CODIGO_PROVEEDOR' &&
              l.matchMethod !== 'ALIAS_CODIGO_PROVEEDOR' &&
              l.matchMethod !== 'ALIAS_DESCRIPCION_XML',
          );
          if (toLearn.length > 0) {
            this.proveedorApi
              .aprenderHomologacionesXml(
                Number(this.draftProveedorId),
                toLearn.map((l) => ({
                  productoId: Number(l.productoId),
                  presentacionId: l.presentacionId,
                  codigoExterno: l.xmlCode ?? null,
                  descripcionXml: l.xmlLabel ?? null,
                  ultimoCosto: Number(l.costoUnitario),
                })),
              )
              .pipe(
                catchError(() => of([])),
                takeUntilDestroyed(this.destroyRef),
              )
              .subscribe((learned) => finalize(learned.length));
            return;
          }
        }
        finalize(0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible guardar el borrador de compra.'));
      },
    });
  }

  protected openDetail(summary: CompraResumen): void {
    this.error.set('');
    this.compraApi
      .consultar(summary.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.detailCompra.set(detail),
        error: (err: unknown) =>
          this.error.set(httpErrorMessage(err, 'No fue posible consultar el detalle de la compra.')),
      });
  }

  protected openPostModal(summary: CompraResumen): void {
    if (summary.estado !== 'BORRADOR') return;
    this.error.set('');
    forkJoin({
      detail: this.compraApi.consultar(summary.id),
      warehouses: this.bodegaApi.listarPorSucursal(summary.sucursalId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, warehouses }) => {
          const activeWarehouses = warehouses.filter((w) => w.activo);
          this.postWarehouses.set(activeWarehouses);
          this.postBodegaId = activeWarehouses[0]?.id ?? null;
          this.postLots = detail.lineas
            .filter((line) => Boolean(line.controlaVencimiento))
            .map((line) => ({
              detalleCompraId: line.id,
              sku: line.sku,
              descripcion: line.descripcion,
              numeroLote: '',
              fechaFabricacion: '',
              fechaVencimiento: '',
            }));
          this.postTarget.set(detail);
        },
        error: (err: unknown) =>
          this.error.set(httpErrorMessage(err, 'No fue posible preparar la contabilización de la compra.')),
      });
  }

  protected closePostModal(): void {
    if (this.saving()) return;
    this.postTarget.set(null);
    this.postLots = [];
  }

  protected confirmPost(): void {
    const target = this.postTarget();
    if (!target || !this.postBodegaId) {
      this.error.set('Selecciona una bodega activa para recibir la mercancía.');
      return;
    }
    const missingLot = this.postLots.find((l) => !l.numeroLote.trim() || !l.fechaVencimiento);
    if (missingLot) {
      this.error.set(`Ingresa número de lote y vencimiento para ${missingLot.descripcion}.`);
      return;
    }

    this.saving.set(true);
    this.error.set('');

    const lotes: CompraLoteRequest[] = this.postLots.map((l) => ({
      detalleCompraId: l.detalleCompraId,
      numeroLote: l.numeroLote.trim(),
      fechaFabricacion: l.fechaFabricacion || null,
      fechaVencimiento: l.fechaVencimiento,
    }));

    this.compraApi
      .contabilizar(target.id, { bodegaId: Number(this.postBodegaId), lotes })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (posted) => {
          this.saving.set(false);
          this.postTarget.set(null);
          this.postLots = [];
          this.notice.set(
            `Compra ${posted.numeroFactura} contabilizada. Stock, costo promedio y cuenta por pagar actualizados.`,
          );
          this.load(this.page());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible contabilizar la compra.'));
        },
      });
  }

  protected confirmCancel(): void {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.compraApi
      .anular(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.cancelTarget.set(null);
          this.notice.set(`Borrador de compra ${target.numeroFactura} anulado.`);
          this.load(this.page());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.cancelTarget.set(null);
          this.error.set(httpErrorMessage(err, 'No fue posible anular la compra.'));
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

  private emptyLine(): DraftLine {
    return {
      rowId: this.nextRowId++,
      productoId: null,
      selectedProduct: null,
      presentacionId: null,
      cantidad: 1,
      costoUnitario: 0,
      descuento: 0,
    };
  }

  private empresaId(): number {
    return this.authSession.session()?.idUser ?? 1;
  }
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function roundCost(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}
