import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { CategoriaApi } from '../categorias/categoria-api';
import { Categoria } from '../categorias/categoria.model';
import { ImpuestoApi } from '../impuestos/impuesto-api';
import { Impuesto } from '../impuestos/impuesto.model';
import { MarcaApi } from '../marcas/marca-api';
import { Marca } from '../marcas/marca.model';
import { MedidaApi } from '../medidas/medida-api';
import { Medida } from '../medidas/medida.model';
import { ProductoApi } from './producto-api';
import { ProductoCompuestoForm } from './producto-compuesto-form';
import { ProductoForm } from './producto-form';
import { getRootCategories, getSubcategoriesFor, resolveCategoryHierarchy } from './category-hierarchy';
import {
  Agrupacion,
  CrearProductoCompuestoRequest,
  PrecioProducto,
  Producto,
  ProductoRequest,
} from './producto.model';

interface ProductoRow {
  id: number;
  sku: string;
  descripcion: string;
  tipoTexto: string;
  categoriaNombre: string;
  subcategoriaNombre: string;
  precioTexto: string;
  codigosResumen: string;
  activo: boolean;
  raw: Producto;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DatePipe, PageHeader, SearchInput, DataTable, ConfirmDialog, ProductoForm, ProductoCompuestoForm],
  selector: 'app-producto-list',
  styleUrl: './producto-list.scss',
  templateUrl: './producto-list.html',
})
export class ProductoList implements OnInit {
  private readonly api = inject(ProductoApi);
  private readonly marcaApi = inject(MarcaApi);
  private readonly categoriaApi = inject(CategoriaApi);
  private readonly medidaApi = inject(MedidaApi);
  private readonly impuestoApi = inject(ImpuestoApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageData = signal<PageResult<Producto>>({
    content: [],
    totalElements: 0,
    totalPages: 0,
    number: 0,
    size: 10,
  });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly search = signal('');
  protected readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  protected readonly categoryFilter = signal<number | null>(null);
  protected readonly subcategoryFilter = signal<number | null>(null);

  protected readonly marcas = signal<Marca[]>([]);
  protected readonly categorias = signal<Categoria[]>([]);
  protected readonly medidas = signal<Medida[]>([]);
  protected readonly impuestos = signal<Impuesto[]>([]);
  protected readonly agrupaciones = signal<Agrupacion[]>([]);

  protected readonly rootCategories = computed(() => getRootCategories(this.categorias()));
  protected readonly availableSubcategories = computed(() =>
    getSubcategoriesFor(this.categoryFilter(), this.categorias()),
  );

  protected readonly editing = signal<Producto | null | undefined>(undefined);
  protected readonly creatingCompound = signal(false);
  protected readonly details = signal<Producto | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly priceHistory = signal<PrecioProducto[]>([]);
  protected readonly priceHistoryLoading = signal(false);
  protected readonly pendingStatus = signal<Producto | null>(null);

  protected readonly columns: DataTableColumn[] = [
    { key: 'sku', label: 'SKU' },
    { key: 'descripcion', label: 'Descripción' },
    { key: 'tipoTexto', label: 'Tipo' },
    { key: 'categoriaNombre', label: 'Categoría' },
    { key: 'subcategoriaNombre', label: 'Subcategoría' },
    { key: 'precioTexto', label: 'Precio venta' },
    { key: 'codigosResumen', label: 'Código principal' },
    { key: 'activo', label: 'Estado', kind: 'status' },
  ];

  protected readonly actions: DataTableAction[] = [
    { id: 'view', label: 'Ver detalle' },
    { id: 'edit', label: 'Editar' },
    { id: 'status', label: 'Inactivar / activar' },
  ];

  protected readonly tableRows = computed<ProductoRow[]>(() => {
    const allCategories = this.categorias();
    return this.pageData().content.map((p) => {
      const mainBarcode =
        p.codigosBarras?.find((c) => c.activo && c.principal)?.codigoBarras ??
        p.codigosBarras?.find((c) => c.activo)?.codigoBarras ??
        '—';
      const hierarchy = resolveCategoryHierarchy(p.categoriaId, allCategories);
      return {
        id: p.id,
        sku: p.sku,
        descripcion: p.descripcion,
        tipoTexto: p.esCompuesto ? 'Compuesto' : 'Simple',
        categoriaNombre: hierarchy.parentName,
        subcategoriaNombre: hierarchy.subcategoryName,
        precioTexto: p.precioVenta === null ? 'Sin precio' : this.money(p.precioVenta),
        codigosResumen: mainBarcode,
        activo: p.activo,
        raw: p,
      };
    });
  });

  ngOnInit(): void {
    this.loadCatalogs();
    this.load(0, 10);
  }

  protected load(page = this.pageData().number, size = this.pageData().size): void {
    this.loading.set(true);
    this.error.set('');
    const activo =
      this.statusFilter() === 'ALL' ? null : this.statusFilter() === 'ACTIVE';
    const effectiveCategoryId = this.subcategoryFilter() ?? this.categoryFilter();
    this.api
      .listar({
        page,
        size,
        q: this.search(),
        activo,
        categoriaId: effectiveCategoryId,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.pageData.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudieron cargar los productos.'));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onStatusFilterChange(value: 'ALL' | 'ACTIVE' | 'INACTIVE'): void {
    this.statusFilter.set(value);
    this.load(0, this.pageData().size);
  }

  protected onCategoryFilterChange(value: number | null): void {
    this.categoryFilter.set(value);
    this.subcategoryFilter.set(null);
    this.load(0, this.pageData().size);
  }

  protected onSubcategoryFilterChange(value: number | null): void {
    this.subcategoryFilter.set(value);
    this.load(0, this.pageData().size);
  }

  protected categoryParentLabel(categoriaId: number | null): string {
    return resolveCategoryHierarchy(categoriaId, this.categorias()).parentName;
  }

  protected subcategoryLabel(categoriaId: number | null): string {
    return resolveCategoryHierarchy(categoriaId, this.categorias()).subcategoryName;
  }

  protected onPageChange(event: { page: number; size: number }): void {
    this.load(event.page, event.size);
  }

  protected openCreate(): void {
    this.notice.set('');
    this.error.set('');
    this.details.set(null);
    this.priceHistory.set([]);
    this.creatingCompound.set(false);
    this.editing.set(null);
  }

  protected openCreateCompound(): void {
    this.notice.set('');
    this.error.set('');
    this.details.set(null);
    this.priceHistory.set([]);
    this.editing.set(undefined);
    this.creatingCompound.set(true);
  }

  protected saveCompound(request: CrearProductoCompuestoRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .crearCompuesto(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.creatingCompound.set(false);
          this.notice.set(
            `Producto compuesto ${created.sku} · ${created.descripcion} creado (${request.cantidadInicial} unidades armadas).`,
          );
          this.load(0);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No se pudo crear el producto compuesto.'));
        },
      });
  }

  protected onAction(event: { action: string; row: object }): void {
    const product = (event.row as ProductoRow).raw;
    this.notice.set('');
    if (event.action === 'view') this.loadDetails(product.id);
    if (event.action === 'edit') this.openEdit(product);
    if (event.action === 'status') this.pendingStatus.set(product);
  }

  protected save(request: ProductoRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const current = this.editing();
    const operation$ = current ? this.api.actualizar(current.id, request) : this.api.crear(request);
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.priceHistory.set([]);
        this.notice.set(current ? 'Producto actualizado correctamente.' : 'Producto creado correctamente.');
        this.load(current ? this.pageData().number : 0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo guardar el producto.'));
      },
    });
  }

  protected confirmChangeStatus(): void {
    const product = this.pendingStatus();
    if (!product || this.saving()) return;
    this.saving.set(true);
    this.api
      .cambiarEstado(product.id, !product.activo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.notice.set(product.activo ? 'Producto inactivado.' : 'Producto activado.');
          this.load();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.error.set(httpErrorMessage(err, 'No se pudo actualizar el estado del producto.'));
        },
      });
  }

  protected money(value: number | null): string {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(Number(value));
  }

  protected taxLabel(impuestoId: number): string {
    const tax = this.impuestos().find((item) => item.id === impuestoId);
    return tax ? `${tax.codigo} · ${tax.descripcion}` : `Impuesto #${impuestoId}`;
  }

  protected measureLabel(medidaId: number): string {
    const measure = this.medidas().find((item) => item.id === medidaId);
    return measure ? `${measure.descripcion} (${measure.abreviatura})` : `Medida #${medidaId}`;
  }

  private openEdit(product: Producto): void {
    this.details.set(null);
    this.creatingCompound.set(false);
    this.priceHistory.set([]);
    this.editing.set(product);
    this.loadPriceHistory(product.id);
  }

  private loadDetails(id: number): void {
    this.detailLoading.set(true);
    this.details.set(null);
    this.priceHistory.set([]);
    forkJoin({
      product: this.api.consultar(id),
      history: this.api.historialPrecios(id).pipe(catchError(() => of([] as PrecioProducto[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ product, history }) => {
          this.details.set(product);
          this.priceHistory.set(history);
          this.detailLoading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle del producto.'));
          this.detailLoading.set(false);
        },
      });
  }

  private loadPriceHistory(productId: number): void {
    this.priceHistoryLoading.set(true);
    this.api
      .historialPrecios(productId)
      .pipe(
        catchError(() => of([] as PrecioProducto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((history) => {
        this.priceHistory.set(history);
        this.priceHistoryLoading.set(false);
      });
  }

  private loadCatalogs(): void {
    const empty = <T>(): PageResult<T> => ({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 });
    forkJoin({
      marcas: this.marcaApi.listar(0, 200).pipe(catchError(() => of(empty<Marca>()))),
      categorias: this.categoriaApi.listar(0, 200).pipe(catchError(() => of(empty<Categoria>()))),
      medidas: this.medidaApi.listar(0, 100).pipe(catchError(() => of(empty<Medida>()))),
      impuestos: this.impuestoApi.listar(0, 100).pipe(catchError(() => of(empty<Impuesto>()))),
      agrupaciones: this.api.listarAgrupaciones(0, 100).pipe(catchError(() => of(empty<Agrupacion>()))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ marcas, categorias, medidas, impuestos, agrupaciones }) => {
        this.marcas.set(marcas.content);
        this.categorias.set(categorias.content);
        this.medidas.set(medidas.content);
        this.impuestos.set(impuestos.content);
        this.agrupaciones.set(agrupaciones.content);
      });
  }
}
