import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthSession } from '../../../core/services/auth-session';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { BodegaApi } from '../../administracion/bodegas/bodega-api';
import { Bodega } from '../../administracion/bodegas/bodega.model';
import { SucursalApi } from '../../administracion/sucursales/sucursal-api';
import { Sucursal } from '../../administracion/sucursales/sucursal.model';
import { InventarioApi } from '../../inventario/inventario-api';
import { StockItem } from '../../inventario/inventario.model';
import { Categoria } from '../categorias/categoria.model';
import { Impuesto } from '../impuestos/impuesto.model';
import { Marca } from '../marcas/marca.model';
import { Medida } from '../medidas/medida.model';
import { getRootCategories, getSubcategoriesFor } from './category-hierarchy';
import { PriceMarginAssistant } from './price-margin-assistant';
import { MarginTaxInput, calculateTaxRowAmount } from './price-margin.utils';
import {
  Agrupacion,
  CodigoBarrasRequest,
  CrearProductoCompuestoRequest,
  ProductoImpuestoRequest,
} from './producto.model';

export interface SelectedComponentRow {
  productoHijoId: number;
  sku: string;
  descripcion: string;
  disponible: number;
  costoPromedio: number;
  permiteFraccion: boolean;
  cantidad: number;
}

interface TaxRow extends ProductoImpuestoRequest {
  uid: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, FormActions, PriceMarginAssistant],
  selector: 'app-producto-compuesto-form',
  styleUrl: './producto-compuesto-form.scss',
  templateUrl: './producto-compuesto-form.html',
})
export class ProductoCompuestoForm implements OnInit, OnChanges {
  private readonly sucursalApi = inject(SucursalApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly inventarioApi = inject(InventarioApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  @Input() processing = false;
  @Input() marcas: Marca[] = [];
  @Input() categorias: Categoria[] = [];
  @Input() medidas: Medida[] = [];
  @Input() impuestos: Impuesto[] = [];
  @Input() agrupaciones: Agrupacion[] = [];
  @Output() readonly saved = new EventEmitter<CrearProductoCompuestoRequest>();
  @Output() readonly cancelled = new EventEmitter<void>();

  protected readonly validationError = signal('');
  protected readonly stockError = signal('');
  protected readonly loadingStock = signal(false);

  protected readonly branches = signal<Sucursal[]>([]);
  protected readonly warehouses = signal<Bodega[]>([]);
  protected readonly selectedBranchId = signal<number | null>(null);
  protected readonly selectedWarehouseId = signal<number | null>(null);

  protected readonly warehouseStock = signal<StockItem[]>([]);
  protected readonly componentSearch = signal('');
  protected readonly selectedComponents = signal<SelectedComponentRow[]>([]);
  protected readonly taxes = signal<TaxRow[]>([]);
  private nextUid = 1;

  protected sku = '';
  protected descripcion = '';
  protected nombreFactura = '';
  protected marcaId: number | null = null;
  protected categoriaPadreId: number | null = null;
  protected subcategoriaId: number | null = null;
  protected agrupacionId: number | null = null;
  protected medidaInventarioId: number | null = null;
  protected precioVenta: number | null = null;
  protected motivoPrecio = '';
  protected barcodePrincipal = '';
  protected cantidadInicial = 1;
  protected observacionArmado = '';

  protected readonly availableStockCandidates = computed(() => {
    const selectedIds = new Set(this.selectedComponents().map((c) => c.productoHijoId));
    const q = this.componentSearch().trim().toLowerCase();
    return this.warehouseStock().filter((item) => {
      if (item.esCompuesto) return false;
      if (Number(item.disponible || 0) <= 0) return false;
      if (selectedIds.has(item.productoId)) return false;
      if (!q) return true;
      return (
        (item.sku ?? '').toLowerCase().includes(q) ||
        (item.descripcion ?? '').toLowerCase().includes(q)
      );
    });
  });

  protected readonly maximoArmable = computed(() => {
    const rows = this.selectedComponents();
    if (!rows.length) return 0;
    let min = Number.POSITIVE_INFINITY;
    for (const row of rows) {
      const qty = Number(row.cantidad);
      if (!Number.isFinite(qty) || qty <= 0) return 0;
      const byComp = Math.floor(row.disponible / qty);
      if (byComp < min) min = byComp;
    }
    return Number.isFinite(min) ? Math.max(0, min) : 0;
  });

  protected readonly costoReferenciaUnitario = computed(() =>
    this.selectedComponents().reduce(
      (sum, row) => sum + Math.max(0, Number(row.cantidad) || 0) * row.costoPromedio,
      0,
    ),
  );

  ngOnInit(): void {
    this.ensureDefaultMeasure();
    this.loadBranches();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['medidas']) {
      this.ensureDefaultMeasure();
    }
  }

  protected get rootCategories(): Categoria[] {
    return getRootCategories(this.categorias);
  }

  protected get availableSubcategories(): Categoria[] {
    return getSubcategoriesFor(this.categoriaPadreId, this.categorias);
  }

  protected get missingRequirements(): string[] {
    const missing: string[] = [];
    if (!this.selectedWarehouseId()) missing.push('Bodega de armado');
    const comps = this.selectedComponents();
    if (!comps.length) {
      missing.push('Al menos un componente desde inventario');
    } else {
      const invalidComp = comps.some(
        (row) =>
          !Number.isFinite(row.cantidad) ||
          row.cantidad <= 0 ||
          (!row.permiteFraccion && !Number.isInteger(row.cantidad)),
      );
      if (invalidComp) missing.push('Cantidad válida en los componentes');
      const qtyInicial = Number(this.cantidadInicial ?? 0);
      if (!Number.isFinite(qtyInicial) || qtyInicial < 0 || !Number.isInteger(qtyInicial) || qtyInicial > this.maximoArmable()) {
        missing.push(`Cantidad inicial entera entre 0 y ${this.maximoArmable()}`);
      }
    }

    const sku = this.sku.trim();
    if (!sku) missing.push('SKU compuesto');
    else if (sku.length > 60) missing.push('SKU (máx. 60 caracteres)');

    const descripcion = this.descripcion.trim();
    if (!descripcion) missing.push('Descripción');
    else if (descripcion.length > 180) missing.push('Descripción (máx. 180 caracteres)');

    if (!this.medidaInventarioId) missing.push('Medida inventario');

    if (this.precioVenta !== null && (this.precioVenta as unknown) !== '' && Number(this.precioVenta) < 0) {
      missing.push('Precio de venta mayor o igual a 0');
    }

    const seenTaxes = new Set<number>();
    for (const row of this.taxes()) {
      const id = Number(row.impuestoId);
      if (!id || seenTaxes.has(id)) {
        missing.push('Impuestos válidos sin repetir');
        break;
      }
      seenTaxes.add(id);
    }

    return missing;
  }

  protected get canSubmit(): boolean {
    return this.missingRequirements.length === 0;
  }

  protected get marginTaxes(): MarginTaxInput[] {
    return this.taxes()
      .map((row) => {
        const catalog = this.impuestos.find((imp) => imp.id === Number(row.impuestoId));
        if (!catalog) return null;
        return {
          porcentaje: Number(catalog.porcentaje ?? 0),
          tipo: catalog.tipo,
          valorEspecifico:
            row.valorEspecifico === null || (row.valorEspecifico as unknown) === ''
              ? null
              : Number(row.valorEspecifico),
          incluidoEnPrecio: Boolean(row.incluidoEnPrecio),
          activo: Boolean(row.activo && catalog.activo),
        };
      })
      .filter((item): item is MarginTaxInput => item !== null);
  }

  protected onApplySuggestedPrice(price: number): void {
    this.precioVenta = price;
  }

  protected isFixedTaxRow(row: TaxRow): boolean {
    const catalog = this.impuestos.find((imp) => imp.id === Number(row.impuestoId));
    return (catalog?.tipo ?? '').toUpperCase() === 'VALOR_FIJO';
  }

  protected onTaxChanged(row: TaxRow): void {
    if (!this.isFixedTaxRow(row)) {
      row.valorEspecifico = null;
    }
  }

  protected computedTaxDisplay(row: TaxRow): string {
    const catalog = this.impuestos.find((imp) => imp.id === Number(row.impuestoId));
    if (!catalog) return '—';
    const taxInput: MarginTaxInput = {
      porcentaje: Number(catalog.porcentaje ?? 0),
      tipo: catalog.tipo,
      valorEspecifico:
        row.valorEspecifico === null || (row.valorEspecifico as unknown) === ''
          ? null
          : Number(row.valorEspecifico),
      incluidoEnPrecio: Boolean(row.incluidoEnPrecio),
      activo: Boolean(row.activo && catalog.activo),
    };
    const amount = calculateTaxRowAmount(taxInput, this.marginTaxes, this.precioVenta);
    if (amount === null) return 'Ingresa precio de venta';
    return `${this.money(amount)} (${catalog.porcentaje}%)`;
  }

  protected onParentCategoryChange(parentId: number | null): void {
    this.categoriaPadreId = parentId;
    this.subcategoriaId = null;
  }

  protected onBranchChange(branchId: number | null): void {
    const id = branchId ? Number(branchId) : null;
    this.selectedBranchId.set(id);
    this.selectedWarehouseId.set(null);
    this.warehouses.set([]);
    this.warehouseStock.set([]);
    this.selectedComponents.set([]);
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
          this.stockError.set(httpErrorMessage(err, 'No fue posible consultar las bodegas de la sucursal.')),
      });
  }

  protected onWarehouseChange(warehouseId: number | null): void {
    const id = warehouseId ? Number(warehouseId) : null;
    this.selectedWarehouseId.set(id);
    this.selectedComponents.set([]);
    this.warehouseStock.set([]);
    this.stockError.set('');
    if (!id) return;

    this.loadingStock.set(true);
    this.inventarioApi
      .consultarBodega(id, { soloConStock: true, page: 0, size: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.warehouseStock.set(page.content);
          this.loadingStock.set(false);
        },
        error: (err: unknown) => {
          this.loadingStock.set(false);
          this.stockError.set(httpErrorMessage(err, 'No fue posible consultar el inventario de la bodega.'));
        },
      });
  }

  protected addComponent(item: StockItem): void {
    this.validationError.set('');
    this.selectedComponents.update((rows) => [
      ...rows,
      {
        productoHijoId: item.productoId,
        sku: item.sku || `#${item.productoId}`,
        descripcion: item.descripcion || `Producto #${item.productoId}`,
        disponible: Number(item.disponible || 0),
        costoPromedio: Number(item.costoPromedio || 0),
        permiteFraccion: Boolean(item.permiteFraccion),
        cantidad: 1,
      },
    ]);
    this.clampInitialQuantity();
  }

  protected updateComponentQuantity(productoHijoId: number, value: number | string): void {
    const parsed = Number(value);
    this.selectedComponents.update((rows) =>
      rows.map((row) => (row.productoHijoId === productoHijoId ? { ...row, cantidad: parsed } : row)),
    );
    this.clampInitialQuantity();
  }

  protected removeComponent(productoHijoId: number): void {
    this.selectedComponents.update((rows) => rows.filter((row) => row.productoHijoId !== productoHijoId));
    this.clampInitialQuantity();
  }

  protected maxForRow(row: SelectedComponentRow): number {
    if (!Number.isFinite(row.cantidad) || row.cantidad <= 0) return 0;
    return Math.floor(row.disponible / row.cantidad);
  }

  protected addTax(): void {
    const used = new Set(this.taxes().map((item) => item.impuestoId));
    const available =
      this.impuestos.find((tax) => tax.activo && tax.codigo === 'IVA19' && !used.has(tax.id)) ??
      this.impuestos.find((tax) => tax.activo && !used.has(tax.id)) ??
      this.impuestos.find((tax) => tax.activo) ??
      this.impuestos[0];
    if (!available) return;
    this.taxes.update((rows) => [
      ...rows,
      {
        uid: this.nextUid++,
        impuestoId: available.id,
        valorEspecifico: null,
        incluidoEnPrecio: false,
        activo: true,
      },
    ]);
  }

  protected removeTax(uid: number): void {
    this.taxes.update((rows) => rows.filter((item) => item.uid !== uid));
  }

  protected submit(): void {
    this.validationError.set('');
    const sku = this.sku.trim();
    const descripcion = this.descripcion.trim();
    const bodegaId = this.selectedWarehouseId();

    if (!bodegaId) {
      this.validationError.set('Selecciona una bodega con inventario disponible.');
      return;
    }
    if (!sku || sku.length > 60) {
      this.validationError.set('El SKU es obligatorio (máximo 60 caracteres).');
      return;
    }
    if (!descripcion || descripcion.length > 180) {
      this.validationError.set('La descripción es obligatoria (máximo 180 caracteres).');
      return;
    }
    if (!this.medidaInventarioId) {
      this.validationError.set('Debes seleccionar una unidad de medida.');
      return;
    }
    if (this.precioVenta !== null && Number(this.precioVenta) < 0) {
      this.validationError.set('El precio de venta no puede ser negativo.');
      return;
    }

    const components = this.selectedComponents();
    if (!components.length) {
      this.validationError.set('Debes agregar al menos un producto componente desde el inventario.');
      return;
    }
    for (const row of components) {
      if (!Number.isFinite(row.cantidad) || row.cantidad <= 0) {
        this.validationError.set(`La cantidad del componente ${row.sku} debe ser mayor que cero.`);
        return;
      }
      if (!row.permiteFraccion && !Number.isInteger(row.cantidad)) {
        this.validationError.set(`El componente ${row.sku} no permite cantidades fraccionarias.`);
        return;
      }
    }

    const qtyInicial = Number(this.cantidadInicial ?? 0);
    if (!Number.isFinite(qtyInicial) || qtyInicial < 0 || !Number.isInteger(qtyInicial)) {
      this.validationError.set('La cantidad inicial a armar debe ser un número entero mayor o igual a 0.');
      return;
    }
    if (qtyInicial > this.maximoArmable()) {
      this.validationError.set(
        `Solo es posible armar hasta ${this.maximoArmable()} unidades con el inventario libre actual de los componentes.`,
      );
      return;
    }

    const codigosBarras: CodigoBarrasRequest[] = [];
    const barcode = this.barcodePrincipal.trim();
    if (barcode) {
      if (barcode.length > 50) {
        this.validationError.set('El código de barras no puede superar 50 caracteres.');
        return;
      }
      codigosBarras.push({
        codigoBarras: barcode,
        tipoCodigo: 'INTERNO',
        factorConversion: 1,
        principal: true,
        activo: true,
      });
    }

    const impuestosReq: ProductoImpuestoRequest[] = [];
    const seenTaxes = new Set<number>();
    for (const row of this.taxes()) {
      if (!row.impuestoId || seenTaxes.has(Number(row.impuestoId))) {
        this.validationError.set('Revisa los impuestos asociados: no debe haber vacíos ni repetidos.');
        return;
      }
      seenTaxes.add(Number(row.impuestoId));
      const fixedTax = this.isFixedTaxRow(row);
      impuestosReq.push({
        impuestoId: Number(row.impuestoId),
        valorEspecifico:
          !fixedTax || row.valorEspecifico === null || (row.valorEspecifico as unknown) === ''
            ? null
            : Number(row.valorEspecifico),
        incluidoEnPrecio: row.incluidoEnPrecio,
        activo: row.activo,
      });
    }

    this.saved.emit({
      sku,
      descripcion,
      nombreFactura: this.nombreFactura.trim() || null,
      marcaId: this.marcaId,
      categoriaId: this.subcategoriaId ?? this.categoriaPadreId,
      agrupacionId: this.agrupacionId,
      medidaInventarioId: Number(this.medidaInventarioId),
      precioVenta: this.precioVenta === null || (this.precioVenta as unknown) === '' ? null : Number(this.precioVenta),
      motivoPrecio: this.motivoPrecio.trim() || null,
      bodegaId,
      cantidadInicial: qtyInicial,
      observacionArmado: this.observacionArmado.trim() || null,
      codigosBarras,
      impuestos: impuestosReq,
      componentes: components.map((row) => ({
        productoHijoId: row.productoHijoId,
        cantidad: Number(row.cantidad),
      })),
    });
  }

  protected money(value: number | null | undefined): string {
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

  private clampInitialQuantity(): void {
    const max = this.maximoArmable();
    if (max <= 0) {
      this.cantidadInicial = 0;
    } else if (this.cantidadInicial > max) {
      this.cantidadInicial = max;
    } else if (this.cantidadInicial === 0) {
      this.cantidadInicial = 1;
    }
  }

  private ensureDefaultMeasure(): void {
    if (this.medidaInventarioId || !this.medidas.length) return;
    const und = this.medidas.find((m) => m.activo && m.abreviatura?.toUpperCase() === 'UND');
    this.medidaInventarioId = und?.id ?? this.medidas.find((m) => m.activo)?.id ?? null;
  }

  private loadBranches(): void {
    const empresaId = this.authSession.session()?.idUser ?? 1;
    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const active = page.content.filter((s) => s.activo);
          this.branches.set(active);
          if (active.length > 0) {
            this.onBranchChange(active[0].id);
          }
        },
        error: (err: unknown) =>
          this.stockError.set(httpErrorMessage(err, 'No fue posible consultar las sucursales.')),
      });
  }
}
