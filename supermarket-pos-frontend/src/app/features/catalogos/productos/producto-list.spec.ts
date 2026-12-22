import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ProductoList } from './producto-list';

describe('ProductoList', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductoList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads catalogs and products, filters server-side, and toggles product status', () => {
    const fixture = TestBed.createComponent(ProductoList);
    fixture.detectChanges();

    const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 };
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/marcas`).flush(emptyPage);
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/categorias`).flush({
      ...emptyPage,
      content: [{ id: 1, descripcion: 'Granos', categoriaPadreId: null, activo: true }],
      totalElements: 1,
      totalPages: 1,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/medidas`).flush({
      ...emptyPage,
      content: [{ id: 1, descripcion: 'Unidad', abreviatura: 'UND', tipoMedida: 'UNIDAD', activo: true }],
      totalElements: 1,
      totalPages: 1,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/impuestos`).flush(emptyPage);
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/agrupaciones`).flush(emptyPage);

    const initialList = http.expectOne((r) => r.url === `${environment.apiUrl}/v1/productos`);
    initialList.flush({
      content: [
        {
          id: 10,
          sku: 'SKU-10',
          descripcion: 'Arroz Diana 1kg',
          nombreFactura: 'Arroz Diana 1kg',
          marcaId: null,
          categoriaId: 1,
          agrupacionId: null,
          medidaInventarioId: 1,
          permiteFraccion: false,
          controlaVencimiento: false,
          gramosAzucar: null,
          activo: true,
          precioVenta: 4500,
          codigosBarras: [{ id: 1, codigoBarras: '7701001001001', tipoCodigo: 'EAN13', factorConversion: 1, principal: true, activo: true }],
          presentaciones: [],
          impuestos: [],
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
    });

    const component = fixture.componentInstance as unknown as {
      onSearch(q: string): void;
      onStatusFilterChange(status: 'ALL' | 'ACTIVE' | 'INACTIVE'): void;
      onAction(e: { action: string; row: object }): void;
      confirmChangeStatus(): void;
      tableRows(): Array<{ id: number; sku: string; categoriaNombre: string; raw: object }>;
    };

    expect(component.tableRows()).toHaveLength(1);
    expect(component.tableRows()[0].categoriaNombre).toBe('Granos');

    component.onSearch('arroz');
    const searchReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/productos` && r.params.get('q') === 'arroz',
    );
    searchReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });

    component.onStatusFilterChange('ACTIVE');
    const activeReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/productos` && r.params.get('activo') === 'true',
    );
    activeReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });

    component.onAction({
      action: 'status',
      row: { raw: { id: 10, activo: true } },
    });
    component.confirmChangeStatus();
    const patchReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/productos/10/activo` && r.params.get('activo') === 'false',
    );
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush(null);

    const reloadReq = http.expectOne((r) => r.url === `${environment.apiUrl}/v1/productos`);
    reloadReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  });

  it('separates parent category and subcategory in table rows and cascading filters', () => {
    const fixture = TestBed.createComponent(ProductoList);
    fixture.detectChanges();

    const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 };
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/marcas`).flush(emptyPage);
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/categorias`).flush({
      ...emptyPage,
      content: [
        { id: 1, descripcion: 'Leche', categoriaPadreId: null, activo: true },
        { id: 2, descripcion: 'Deslactosada', categoriaPadreId: 1, activo: true },
        { id: 3, descripcion: 'Granos', categoriaPadreId: null, activo: true },
      ],
      totalElements: 3,
      totalPages: 1,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/medidas`).flush(emptyPage);
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/impuestos`).flush(emptyPage);
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/agrupaciones`).flush(emptyPage);

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/productos`).flush({
      content: [
        {
          id: 1,
          sku: '7702177022245',
          descripcion: 'LECHE ENTERA ALQUERIA',
          nombreFactura: null,
          marcaId: 1,
          categoriaId: 2,
          agrupacionId: 1,
          medidaInventarioId: 1,
          permiteFraccion: false,
          controlaVencimiento: false,
          gramosAzucar: null,
          activo: true,
          precioVenta: 5000,
          codigosBarras: [],
          presentaciones: [],
          impuestos: [],
        },
        {
          id: 2,
          sku: 'SKU-ARROZ',
          descripcion: 'Arroz Diana',
          nombreFactura: null,
          marcaId: null,
          categoriaId: 3,
          agrupacionId: null,
          medidaInventarioId: 1,
          permiteFraccion: false,
          controlaVencimiento: false,
          gramosAzucar: null,
          activo: true,
          precioVenta: 4200,
          codigosBarras: [],
          presentaciones: [],
          impuestos: [],
        },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 10,
    });

    const component = fixture.componentInstance as unknown as {
      rootCategories(): Array<{ id: number; descripcion: string }>;
      availableSubcategories(): Array<{ id: number; descripcion: string }>;
      onCategoryFilterChange(id: number | null): void;
      onSubcategoryFilterChange(id: number | null): void;
      tableRows(): Array<{ id: number; categoriaNombre: string; subcategoriaNombre: string }>;
    };

    expect(component.rootCategories().map((c) => c.descripcion)).toEqual(['Leche', 'Granos']);
    expect(component.tableRows()[0].categoriaNombre).toBe('Leche');
    expect(component.tableRows()[0].subcategoriaNombre).toBe('Deslactosada');
    expect(component.tableRows()[1].categoriaNombre).toBe('Granos');
    expect(component.tableRows()[1].subcategoriaNombre).toBe('—');

    component.onCategoryFilterChange(1);
    expect(component.availableSubcategories().map((s) => s.descripcion)).toEqual(['Deslactosada']);
    const parentFilterReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/productos` && r.params.get('categoriaId') === '1',
    );
    parentFilterReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });

    component.onSubcategoryFilterChange(2);
    const subFilterReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/productos` && r.params.get('categoriaId') === '2',
    );
    subFilterReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  });
});
