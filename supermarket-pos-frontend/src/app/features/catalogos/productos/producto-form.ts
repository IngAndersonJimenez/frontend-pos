import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Categoria } from '../categorias/categoria.model';
import { Impuesto } from '../impuestos/impuesto.model';
import { Marca } from '../marcas/marca.model';
import { Medida } from '../medidas/medida.model';
import { getRootCategories, getSubcategoriesFor, resolveCategoryHierarchy } from './category-hierarchy';
import { PriceMarginAssistant } from './price-margin-assistant';
import { MarginTaxInput, calculateTaxRowAmount } from './price-margin.utils';
import {
  Agrupacion,
  CodigoBarrasRequest,
  PrecioProducto,
  PresentacionProductoRequest,
  Producto,
  ProductoImpuestoRequest,
  ProductoRequest,
  TipoCodigoBarras,
} from './producto.model';

interface BarcodeRow extends CodigoBarrasRequest {
  uid: number;
}
interface PresentationRow extends PresentacionProductoRequest {
  uid: number;
}
interface TaxRow extends ProductoImpuestoRequest {
  uid: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DatePipe, FormActions, PriceMarginAssistant],
  selector: 'app-producto-form',
  styleUrl: './producto-form.scss',
  templateUrl: './producto-form.html',
})
export class ProductoForm implements OnChanges {
  @Input() record: Producto | null = null;
  @ViewChild('errorBanner') private errorBanner?: ElementRef<HTMLElement>;
  @Input() processing = false;
  @Input() marcas: Marca[] = [];
  @Input() categorias: Categoria[] = [];
  @Input() medidas: Medida[] = [];
  @Input() impuestos: Impuesto[] = [];
  @Input() agrupaciones: Agrupacion[] = [];
  @Input() priceHistory: PrecioProducto[] = [];
  @Input() priceHistoryLoading = false;
  @Output() readonly saved = new EventEmitter<ProductoRequest>();
  @Output() readonly cancelled = new EventEmitter<void>();

  protected readonly barcodeTypes: TipoCodigoBarras[] = ['EAN13', 'EAN8', 'UPC', 'INTERNO', 'OTRO'];
  protected readonly validationError = signal('');

  protected sku = '';
  protected descripcion = '';
  protected nombreFactura = '';
  protected marcaId: number | null = null;
  protected categoriaPadreId: number | null = null;
  protected subcategoriaId: number | null = null;
  protected agrupacionId: number | null = null;
  protected medidaInventarioId: number | null = null;
  protected permiteFraccion = false;
  protected controlaVencimiento = false;
  protected gramosAzucar: number | null = null;
  protected activo = true;
  protected precioVenta: number | null = null;
  protected precioCompraReferencia: number | null = null;
  protected motivoPrecio = '';

  protected readonly barcodes = signal<BarcodeRow[]>([]);
  protected readonly presentations = signal<PresentationRow[]>([]);
  protected readonly taxes = signal<TaxRow[]>([]);
  private nextUid = 1;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['categorias'] && !changes['record'] && this.record?.categoriaId != null) {
      this.syncCategorySelection(this.record.categoriaId);
      return;
    }
    if (!changes['record'] && !changes['medidas'] && !changes['priceHistory']) {
      return;
    }
    if (changes['priceHistory'] && !changes['record']) {
      const currentPrice = this.priceHistory.find((item) => item.fechaFin === null) ?? this.priceHistory[0];
      if (this.precioCompraReferencia === null) {
        this.precioCompraReferencia = currentPrice?.precioCompraReferencia ?? null;
      }
      return;
    }
    if (changes['medidas'] && !changes['record']) {
      if (!this.record && !this.medidaInventarioId) {
        this.medidaInventarioId = this.medidas.find((m) => m.activo)?.id ?? null;
      }
      return;
    }

    this.validationError.set('');
    const p = this.record;
    if (!p) {
      this.sku = '';
      this.descripcion = '';
      this.nombreFactura = '';
      this.marcaId = null;
      this.categoriaPadreId = null;
      this.subcategoriaId = null;
      this.agrupacionId = null;
      this.medidaInventarioId = this.medidas.find((m) => m.activo)?.id ?? null;
      this.permiteFraccion = false;
      this.controlaVencimiento = false;
      this.gramosAzucar = null;
      this.activo = true;
      this.precioVenta = null;
      this.precioCompraReferencia = null;
      this.motivoPrecio = '';
      this.barcodes.set([]);
      this.presentations.set([]);
      this.taxes.set([]);
      return;
    }

    this.sku = p.sku;
    this.descripcion = p.descripcion;
    this.nombreFactura = p.nombreFactura ?? '';
    this.marcaId = p.marcaId;
    this.syncCategorySelection(p.categoriaId);
    this.agrupacionId = p.agrupacionId;
    this.medidaInventarioId = p.medidaInventarioId;
    this.permiteFraccion = p.permiteFraccion;
    this.controlaVencimiento = p.controlaVencimiento;
    this.gramosAzucar = p.gramosAzucar;
    this.activo = p.activo;
    this.precioVenta = p.precioVenta;
    const currentPrice = this.priceHistory.find((item) => item.fechaFin === null) ?? this.priceHistory[0];
    this.precioCompraReferencia = currentPrice?.precioCompraReferencia ?? null;
    this.motivoPrecio = '';

    this.barcodes.set(
      (p.codigosBarras ?? []).map((item) => ({
        uid: this.nextUid++,
        codigoBarras: item.codigoBarras,
        tipoCodigo: item.tipoCodigo,
        factorConversion: Number(item.factorConversion),
        principal: item.principal,
        activo: item.activo,
      })),
    );
    this.presentations.set(
      (p.presentaciones ?? []).map((item) => ({
        uid: this.nextUid++,
        nombre: item.nombre,
        medidaId: item.medidaId,
        factorABase: Number(item.factorABase),
        descuentoVolumenPct: Number(item.descuentoVolumenPct ?? 0),
        permiteCompra: item.permiteCompra,
        permiteVenta: item.permiteVenta,
        activo: item.activo,
      })),
    );
    this.taxes.set(
      (p.impuestos ?? []).map((item) => ({
        uid: this.nextUid++,
        impuestoId: item.impuestoId,
        valorEspecifico: item.valorEspecifico === null ? null : Number(item.valorEspecifico),
        incluidoEnPrecio: item.incluidoEnPrecio,
        activo: item.activo,
      })),
    );
  }

  protected addBarcode(): void {
    const hasPrimary = this.barcodes().some((item) => item.principal && item.activo);
    this.barcodes.update((rows) => [
      ...rows,
      {
        uid: this.nextUid++,
        codigoBarras: '',
        tipoCodigo: 'EAN13',
        factorConversion: 1,
        principal: !hasPrimary,
        activo: true,
      },
    ]);
  }

  protected removeBarcode(uid: number): void {
    this.barcodes.update((rows) => rows.filter((item) => item.uid !== uid));
  }

  protected setPrimaryBarcode(uid: number, checked: boolean): void {
    this.barcodes.update((rows) =>
      rows.map((item) => ({
        ...item,
        principal: checked ? item.uid === uid : item.uid === uid ? false : item.principal,
      })),
    );
  }

  protected addPresentation(): void {
    const defaultMeasure = this.medidaInventarioId ?? this.medidas[0]?.id ?? 0;
    this.presentations.update((rows) => [
      ...rows,
      {
        uid: this.nextUid++,
        nombre: '',
        medidaId: defaultMeasure,
        factorABase: 1,
        descuentoVolumenPct: 0,
        permiteCompra: true,
        permiteVenta: true,
        activo: true,
      },
    ]);
  }

  protected get unitRealMarginPct(): number | null {
    const cost = Number(this.precioCompraReferencia ?? 0);
    const price = Number(this.precioVenta ?? 0);
    if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(price) || price <= 0) return null;
    return Number((((price - cost) * 100) / price).toFixed(4));
  }

  protected get maxVolumeDiscountPct(): number | null {
    const margin = this.unitRealMarginPct;
    if (margin === null || margin <= 0) return null;
    return Number((margin / 2).toFixed(2));
  }

  protected presentationPreview(row: PresentationRow): {
    text: string;
    invalid: boolean;
  } | null {
    const factor = Number(row.factorABase ?? 0);
    const desc = Number(row.descuentoVolumenPct ?? 0);
    const price = Number(this.precioVenta ?? 0);
    const cost = Number(this.precioCompraReferencia ?? 0);
    if (!Number.isFinite(factor) || factor <= 0) return null;
    if (desc > 0 && (!Number.isFinite(cost) || cost <= 0)) {
      return { text: 'Registra el costo sin IVA arriba para habilitar descuento por volumen.', invalid: true };
    }
    const maxPct = this.maxVolumeDiscountPct;
    if (desc > 0 && (maxPct === null || maxPct <= 0)) {
      return { text: 'El producto no tiene margen positivo para aplicar descuento.', invalid: true };
    }
    if (desc < 0 || desc >= 100) {
      return { text: 'El descuento debe estar entre 0% y menor a 100%.', invalid: true };
    }
    if (maxPct !== null && desc > maxPct) {
      return { text: `Supera el tope máximo de la mitad del margen (${maxPct.toFixed(2)}%).`, invalid: true };
    }
    if (!Number.isFinite(price) || price <= 0) return null;
    const netPkg = price * factor * (1 - desc / 100);
    if (cost > 0 && netPkg > 0) {
      const costPkg = cost * factor;
      const effMargin = ((netPkg - costPkg) * 100) / netPkg;
      const capText = maxPct !== null ? `Tope: ${maxPct.toFixed(2)}% · ` : '';
      return {
        text: `${capText}Empaque neto: ${this.money(netPkg)} · Margen: ${effMargin.toFixed(2)}%`,
        invalid: false,
      };
    }
    return { text: `Empaque neto: ${this.money(netPkg)}`, invalid: false };
  }

  protected removePresentation(uid: number): void {
    this.presentations.update((rows) => rows.filter((item) => item.uid !== uid));
  }

  protected addTax(): void {
    const used = new Set(this.taxes().map((item) => item.impuestoId));
    const available =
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

  private failValidation(message: string): void {
    this.validationError.set(message);
    queueMicrotask(() => {
      this.errorBanner?.nativeElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  protected submit(): void {
    this.validationError.set('');
    const sku = this.sku.trim();
    const descripcion = this.descripcion.trim();
    if (!sku || sku.length > 60) {
      this.failValidation('El SKU es obligatorio (máximo 60 caracteres).');
      return;
    }
    if (!descripcion || descripcion.length > 180) {
      this.failValidation('La descripción es obligatoria (máximo 180 caracteres).');
      return;
    }
    if (!this.medidaInventarioId) {
      this.failValidation('Debes seleccionar una unidad de medida de inventario.');
      return;
    }
    if (this.precioVenta !== null && Number(this.precioVenta) < 0) {
      this.failValidation('El precio de venta no puede ser negativo.');
      return;
    }
    if (this.gramosAzucar !== null && Number(this.gramosAzucar) < 0) {
      this.failValidation('Los gramos de azúcar no pueden ser negativos.');
      return;
    }

    const codigosBarras: CodigoBarrasRequest[] = [];
    for (const row of this.barcodes()) {
      const code = row.codigoBarras.trim();
      if (!code || code.length > 50 || !Number.isFinite(Number(row.factorConversion)) || Number(row.factorConversion) <= 0) {
        this.failValidation('Cada código de barras requiere un valor válido y factor de conversión mayor a 0.');
        return;
      }
      codigosBarras.push({
        codigoBarras: code,
        tipoCodigo: row.tipoCodigo,
        factorConversion: Number(row.factorConversion),
        principal: row.principal,
        activo: row.activo,
      });
    }

    const presentaciones: PresentacionProductoRequest[] = [];
    for (const row of this.presentations()) {
      const nombre = row.nombre.trim();
      if (!nombre || nombre.length > 80 || !row.medidaId || !Number.isFinite(Number(row.factorABase)) || Number(row.factorABase) <= 0) {
        this.failValidation('Cada presentación requiere nombre, medida y factor mayor a 0.');
        return;
      }
      const descPct = Number(row.descuentoVolumenPct ?? 0);
      if (!Number.isFinite(descPct) || descPct < 0 || descPct >= 100) {
        this.failValidation('El descuento por volumen debe estar entre 0% y menor a 100%.');
        return;
      }
      if (row.activo && descPct > 0) {
        const cost = Number(this.precioCompraReferencia ?? 0);
        const maxPct = this.maxVolumeDiscountPct;
        if (!Number.isFinite(cost) || cost <= 0) {
          this.failValidation('Para configurar descuento por volumen primero debes registrar el costo sin IVA del producto.');
          return;
        }
        if (maxPct === null || maxPct <= 0) {
          this.failValidation('No se puede configurar descuento por volumen porque el producto no tiene margen positivo.');
          return;
        }
        if (descPct > maxPct) {
          this.failValidation(`El descuento por volumen de '${nombre}' (${descPct}%) supera la mitad del margen unitario (máximo permitido: ${maxPct.toFixed(2)}%).`);
          return;
        }
      }
      presentaciones.push({
        nombre,
        medidaId: Number(row.medidaId),
        factorABase: Number(row.factorABase),
        descuentoVolumenPct: Number(descPct.toFixed(2)),
        permiteCompra: row.permiteCompra,
        permiteVenta: row.permiteVenta,
        activo: row.activo,
      });
    }

    const impuestosReq: ProductoImpuestoRequest[] = [];
    const seenTaxes = new Set<number>();
    for (const row of this.taxes()) {
      if (!row.impuestoId) {
        this.failValidation('Selecciona un impuesto válido en todas las filas.');
        return;
      }
      if (seenTaxes.has(Number(row.impuestoId))) {
        this.failValidation('No repitas el mismo impuesto en el producto.');
        return;
      }
      seenTaxes.add(Number(row.impuestoId));
      const fixedTax = this.isFixedTaxRow(row);
      if (fixedTax && row.valorEspecifico !== null && Number(row.valorEspecifico) < 0) {
        this.failValidation('El valor específico de un impuesto no puede ser negativo.');
        return;
      }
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
      permiteFraccion: this.permiteFraccion,
      controlaVencimiento: this.controlaVencimiento,
      gramosAzucar: this.gramosAzucar === null || (this.gramosAzucar as unknown) === '' ? null : Number(this.gramosAzucar),
      activo: this.activo,
      precioVenta: this.precioVenta === null || (this.precioVenta as unknown) === '' ? null : Number(this.precioVenta),
      precioCompraReferencia:
        this.precioCompraReferencia === null || (this.precioCompraReferencia as unknown) === ''
          ? null
          : Number(this.precioCompraReferencia),
      motivoPrecio: this.motivoPrecio.trim() || null,
      codigosBarras,
      presentaciones,
      impuestos: impuestosReq,
    });
  }

  protected get rootCategories(): Categoria[] {
    return getRootCategories(this.categorias);
  }

  protected get availableSubcategories(): Categoria[] {
    return getSubcategoriesFor(this.categoriaPadreId, this.categorias);
  }

  protected get missingRequirements(): string[] {
    const missing: string[] = [];
    const sku = this.sku.trim();
    const descripcion = this.descripcion.trim();
    if (!sku) missing.push('SKU');
    else if (sku.length > 60) missing.push('SKU (máx. 60 caracteres)');

    if (!descripcion) missing.push('Descripción');
    else if (descripcion.length > 180) missing.push('Descripción (máx. 180 caracteres)');

    if (!this.medidaInventarioId) missing.push('Medida inventario');

    if (this.precioVenta !== null && (this.precioVenta as unknown) !== '' && Number(this.precioVenta) < 0) {
      missing.push('Precio de venta mayor o igual a 0');
    }
    if (this.gramosAzucar !== null && (this.gramosAzucar as unknown) !== '' && Number(this.gramosAzucar) < 0) {
      missing.push('Gramos de azúcar mayor o igual a 0');
    }

    const hasInvalidBarcode = this.barcodes().some(
      (row) =>
        !row.codigoBarras.trim() ||
        row.codigoBarras.trim().length > 50 ||
        !Number.isFinite(Number(row.factorConversion)) ||
        Number(row.factorConversion) <= 0,
    );
    if (hasInvalidBarcode) missing.push('Código de barras válido y factor > 0');

    const hasInvalidPresentation = this.presentations().some(
      (row) =>
        !row.nombre.trim() ||
        row.nombre.trim().length > 80 ||
        !row.medidaId ||
        !Number.isFinite(Number(row.factorABase)) ||
        Number(row.factorABase) <= 0,
    );
    if (hasInvalidPresentation) missing.push('Nombre, medida y factor > 0 en presentaciones');

    const seenTaxes = new Set<number>();
    let invalidTax = false;
    for (const row of this.taxes()) {
      const id = Number(row.impuestoId);
      if (!id || seenTaxes.has(id)) {
        invalidTax = true;
        break;
      }
      seenTaxes.add(id);
      if (this.isFixedTaxRow(row) && row.valorEspecifico !== null && Number(row.valorEspecifico) < 0) {
        invalidTax = true;
        break;
      }
    }
    if (invalidTax) missing.push('Impuestos válidos sin repetir');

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

  protected get hasFixedTaxSelected(): boolean {
    return this.taxes().some((row) => this.isFixedTaxRow(row));
  }

  protected onTaxChanged(row: TaxRow): void {
    if (!this.isFixedTaxRow(row)) {
      row.valorEspecifico = null;
    }
  }

  protected fixedTaxPlaceholder(row: TaxRow): string {
    const catalog = this.impuestos.find((imp) => imp.id === Number(row.impuestoId));
    return catalog ? `Valor fijo x und. (defecto ${this.money(catalog.porcentaje)})` : 'Valor fijo x unidad';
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

  protected money(value: number | null): string {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(Number(value));
  }

  private syncCategorySelection(categoriaId: number | null): void {
    const hierarchy = resolveCategoryHierarchy(categoriaId, this.categorias);
    this.categoriaPadreId = hierarchy.parentId;
    this.subcategoriaId = hierarchy.subcategoryId;
  }
}
