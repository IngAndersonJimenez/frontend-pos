import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { Categoria } from '../categorias/categoria.model';
import { Impuesto } from '../impuestos/impuesto.model';
import { Marca } from '../marcas/marca.model';
import { Medida } from '../medidas/medida.model';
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
  imports: [FormsModule, DatePipe, FormActions],
  selector: 'app-producto-form',
  styleUrl: './producto-form.scss',
  templateUrl: './producto-form.html',
})
export class ProductoForm implements OnChanges {
  @Input() record: Producto | null = null;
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
  protected categoriaId: number | null = null;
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

  ngOnChanges(): void {
    this.validationError.set('');
    const p = this.record;
    if (!p) {
      this.sku = '';
      this.descripcion = '';
      this.nombreFactura = '';
      this.marcaId = null;
      this.categoriaId = null;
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
    this.categoriaId = p.categoriaId;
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
        permiteCompra: true,
        permiteVenta: true,
        activo: true,
      },
    ]);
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

  protected submit(): void {
    this.validationError.set('');
    const sku = this.sku.trim();
    const descripcion = this.descripcion.trim();
    if (!sku || sku.length > 60) {
      this.validationError.set('El SKU es obligatorio (máximo 60 caracteres).');
      return;
    }
    if (!descripcion || descripcion.length > 180) {
      this.validationError.set('La descripción es obligatoria (máximo 180 caracteres).');
      return;
    }
    if (!this.medidaInventarioId) {
      this.validationError.set('Debes seleccionar una unidad de medida de inventario.');
      return;
    }
    if (this.precioVenta !== null && Number(this.precioVenta) < 0) {
      this.validationError.set('El precio de venta no puede ser negativo.');
      return;
    }
    if (this.gramosAzucar !== null && Number(this.gramosAzucar) < 0) {
      this.validationError.set('Los gramos de azúcar no pueden ser negativos.');
      return;
    }

    const codigosBarras: CodigoBarrasRequest[] = [];
    for (const row of this.barcodes()) {
      const code = row.codigoBarras.trim();
      if (!code || code.length > 50 || !Number.isFinite(Number(row.factorConversion)) || Number(row.factorConversion) <= 0) {
        this.validationError.set('Cada código de barras requiere un valor válido y factor de conversión mayor a 0.');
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
        this.validationError.set('Cada presentación requiere nombre, medida y factor mayor a 0.');
        return;
      }
      presentaciones.push({
        nombre,
        medidaId: Number(row.medidaId),
        factorABase: Number(row.factorABase),
        permiteCompra: row.permiteCompra,
        permiteVenta: row.permiteVenta,
        activo: row.activo,
      });
    }

    const impuestosReq: ProductoImpuestoRequest[] = [];
    const seenTaxes = new Set<number>();
    for (const row of this.taxes()) {
      if (!row.impuestoId) {
        this.validationError.set('Selecciona un impuesto válido en todas las filas.');
        return;
      }
      if (seenTaxes.has(Number(row.impuestoId))) {
        this.validationError.set('No repitas el mismo impuesto en el producto.');
        return;
      }
      seenTaxes.add(Number(row.impuestoId));
      if (row.valorEspecifico !== null && Number(row.valorEspecifico) < 0) {
        this.validationError.set('El valor específico de un impuesto no puede ser negativo.');
        return;
      }
      impuestosReq.push({
        impuestoId: Number(row.impuestoId),
        valorEspecifico: row.valorEspecifico === null || (row.valorEspecifico as unknown) === '' ? null : Number(row.valorEspecifico),
        incluidoEnPrecio: row.incluidoEnPrecio,
        activo: row.activo,
      });
    }

    this.saved.emit({
      sku,
      descripcion,
      nombreFactura: this.nombreFactura.trim() || null,
      marcaId: this.marcaId,
      categoriaId: this.categoriaId,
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

  protected money(value: number | null): string {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(Number(value));
  }
}
