import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { CompraPage } from './compra-page';

describe('CompraPage full-page editor with DIAN XML/ZIP import', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CompraPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('does not preload full product catalog on init, opens full-page editor on XML import, and saves draft', () => {
    const fixture = TestBed.createComponent(CompraPage);
    fixture.detectChanges();

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/sucursales`).flush({
      content: [{ id: 1, codigo: 'SUC1', nombre: 'Principal', activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/proveedores`).flush({
      content: [
        {
          id: 7,
          tipoDocumento: 'NIT',
          numeroDocumento: '900123456',
          razonSocial: 'Distribuidora Lacteos SAS',
          nombreComercial: null,
          contacto: null,
          correo: 'fact@lacteos.co',
          telefono: null,
          direccion: null,
          plazoPagoDias: 30,
          activo: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 200,
    });
    // Must NOT eagerly load all products on init
    http.expectNone((r) => r.url === `${environment.apiUrl}/v1/productos`);

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/compras`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });

    const component = fixture.componentInstance as unknown as {
      onXmlFileSelected(ev: Event): void;
      submitDraft(): void;
      draftOpen(): boolean;
      draftNumeroFactura: string;
      draftProveedorId: number | null;
      matchedLinesCount: number;
      pendingLinesCount: number;
      notice(): string;
    };

    const file = new File(['<Invoice/>'], 'SETT9901.xml', { type: 'application/xml' });
    component.onXmlFileSelected({ target: { files: [file], value: 'SETT9901.xml' } } as unknown as Event);

    const importReq = http.expectOne(`${environment.apiUrl}/v1/compras/importar-xml`);
    expect(importReq.request.method).toBe('POST');
    importReq.flush({
      nombreArchivo: 'SETT9901.xml',
      numeroFactura: 'SETT9901',
      fechaEmision: '2026-12-17',
      fechaVencimiento: '2027-01-16',
      cufe: 'cufe-9901',
      moneda: 'COP',
      proveedorNit: '900123456',
      proveedorNombre: 'Distribuidora Lacteos SAS',
      proveedorCorreo: 'fact@lacteos.co',
      proveedorTelefono: null,
      proveedorDireccion: null,
      proveedorIdSugerido: 7,
      proveedorNombreSugerido: 'Distribuidora Lacteos SAS',
      subtotalXml: 20000,
      descuentoXml: 0,
      impuestoXml: 3800,
      totalXml: 23800,
      lineas: [
        {
          numeroLinea: '1',
          codigoExterno: 'PROV-1',
          codigoEstandar: '7702177022245',
          descripcionXml: 'Leche Entera 1L',
          cantidad: 10,
          costoUnitario: 2000,
          descuento: 0,
          impuesto: 3800,
          porcentajeImpuesto: 19,
          totalLinea: 23800,
          productoIdSugerido: 1,
          skuSugerido: 'LECHE-1L',
          descripcionSugerida: 'Leche Entera 1L',
          presentacionIdSugerida: null,
          metodoEmparejamiento: 'CODIGO_PROVEEDOR',
        },
      ],
      advertencias: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/productos/1`).flush({
      id: 1,
      sku: 'LECHE-1L',
      descripcion: 'Leche Entera 1L',
      presentaciones: [
        { id: 10, nombre: 'Paca x12', medidaId: 1, factorABase: 12, permiteCompra: true, permiteVenta: true, activo: true },
      ],
    });
    fixture.detectChanges();

    // Editor renders full-page (no modal-backdrop)
    const el = fixture.nativeElement as HTMLElement;
    expect(component.draftOpen()).toBe(true);
    expect(el.querySelector('.modal-backdrop')).toBeNull();
    expect(el.querySelector('.line-presentation select')).not.toBeNull();
    expect(component.draftNumeroFactura).toBe('SETT9901');
    expect(component.draftProveedorId).toBe(7);
    expect(component.matchedLinesCount).toBe(1);
    expect(component.pendingLinesCount).toBe(0);

    component.submitDraft();
    const createReq = http.expectOne(
      (r) => r.method === 'POST' && r.url === `${environment.apiUrl}/v1/compras`,
    );
    expect(createReq.request.body).toMatchObject({
      proveedorId: 7,
      numeroFactura: 'SETT9901',
      lineas: [{ productoId: 1, cantidad: 10, costoUnitarioPresentacion: 2000, descuento: 0 }],
    });
    createReq.flush({
      id: 15,
      numeroFactura: 'SETT9901',
      estado: 'BORRADOR',
      proveedorId: 7,
      empresaId: 1,
      sucursalId: 1,
      fechaEmision: '2026-12-17',
      subtotal: 20000,
      descuento: 0,
      impuesto: 3800,
      total: 23800,
      lineas: [],
    });

    http.expectOne((r) => r.method === 'GET' && r.url === `${environment.apiUrl}/v1/compras`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });

    expect(component.draftOpen()).toBe(false);
    expect(component.notice()).toContain('SETT9901');
  });

  it('re-matches pending XML lines when selecting supplier and learns manual pairings in one batch call', () => {
    const fixture = TestBed.createComponent(CompraPage);
    fixture.detectChanges();

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/sucursales`).flush({
      content: [{ id: 1, codigo: 'SUC1', nombre: 'Principal', activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/proveedores`).flush({
      content: [
        {
          id: 9,
          tipoDocumento: 'NIT',
          numeroDocumento: '890903858',
          razonSocial: 'Industria Nacional de Gaseosas',
          nombreComercial: null,
          contacto: null,
          correo: null,
          telefono: null,
          direccion: null,
          plazoPagoDias: 30,
          activo: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 200,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/compras`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });

    const component = fixture.componentInstance as unknown as {
      onXmlFileSelected(ev: Event): void;
      onDraftSupplierChange(id: number | null): void;
      onLineProductSelected(line: { rowId: number }, product: { id: number; sku: string; descripcion: string }): void;
      submitDraft(): void;
      draftLines: { rowId: number; productoId: number | null; matchMethod?: string }[];
      notice(): string;
    };

    const file = new File(['<Invoice/>'], 'FVBR.xml', { type: 'application/xml' });
    component.onXmlFileSelected({ target: { files: [file], value: 'FVBR.xml' } } as unknown as Event);

    http.expectOne(`${environment.apiUrl}/v1/compras/importar-xml`).flush({
      nombreArchivo: 'FVBR.xml',
      numeroFactura: 'FVBR315',
      fechaEmision: '2026-12-18',
      fechaVencimiento: null,
      cufe: null,
      moneda: 'COP',
      proveedorNit: '890903858',
      proveedorNombre: 'Industria Nacional de Gaseosas',
      proveedorCorreo: null,
      proveedorTelefono: null,
      proveedorDireccion: null,
      proveedorIdSugerido: null,
      proveedorNombreSugerido: null,
      subtotalXml: 30000,
      descuentoXml: 0,
      impuestoXml: 0,
      totalXml: 30000,
      lineas: [
        {
          numeroLinea: '1',
          codigoExterno: '160186',
          codigoEstandar: null,
          descripcionXml: 'FUZE DURAZNO 400ML',
          cantidad: 2,
          costoUnitario: 10000,
          descuento: 0,
          impuesto: 0,
          porcentajeImpuesto: 0,
          totalLinea: 20000,
          productoIdSugerido: null,
          skuSugerido: null,
          descripcionSugerida: null,
          presentacionIdSugerida: null,
          metodoEmparejamiento: 'NO_ENCONTRADO',
        },
        {
          numeroLinea: '2',
          codigoExterno: null,
          codigoEstandar: null,
          descripcionXml: 'BRISA MANZANA 600ML',
          cantidad: 1,
          costoUnitario: 10000,
          descuento: 0,
          impuesto: 0,
          porcentajeImpuesto: 0,
          totalLinea: 10000,
          productoIdSugerido: null,
          skuSugerido: null,
          descripcionSugerida: null,
          presentacionIdSugerida: null,
          metodoEmparejamiento: 'NO_ENCONTRADO',
        },
      ],
      advertencias: [],
    });

    // Selecting supplier triggers re-matching of pending lines
    component.onDraftSupplierChange(9);
    const suggestReq = http.expectOne(`${environment.apiUrl}/v1/proveedores/9/homologaciones-xml/sugerir`);
    expect(suggestReq.request.method).toBe('POST');
    expect(suggestReq.request.body.lineas).toHaveLength(2);
    suggestReq.flush([
      {
        numeroLinea: String(component.draftLines[0].rowId),
        productoIdSugerido: 50,
        skuSugerido: 'FUZE-400',
        descripcionSugerida: 'Fuze Durazno 400ml',
        presentacionIdSugerida: null,
        metodoEmparejamiento: 'ALIAS_CODIGO_PROVEEDOR',
      },
      {
        numeroLinea: String(component.draftLines[1].rowId),
        productoIdSugerido: null,
        skuSugerido: null,
        descripcionSugerida: null,
        presentacionIdSugerida: null,
        metodoEmparejamiento: 'NO_ENCONTRADO',
      },
    ]);

    expect(component.draftLines[0].productoId).toBe(50);
    expect(component.draftLines[0].matchMethod).toBe('ALIAS_CODIGO_PROVEEDOR');
    http.expectOne(`${environment.apiUrl}/v1/productos/50`).flush({
      id: 50,
      sku: 'FUZE-400',
      descripcion: 'Fuze Durazno 400ml',
      presentaciones: [],
    });

    // Manually pair the remaining description-only line
    component.onLineProductSelected(component.draftLines[1], {
      id: 60,
      sku: 'BRISA-600',
      descripcion: 'Agua Brisa Manzana 600ml',
    });
    http.expectOne(`${environment.apiUrl}/v1/productos/60`).flush({
      id: 60,
      sku: 'BRISA-600',
      descripcion: 'Agua Brisa Manzana 600ml',
      presentaciones: [],
    });

    component.submitDraft();
    http.expectOne((r) => r.method === 'POST' && r.url === `${environment.apiUrl}/v1/compras`).flush({
      id: 22,
      numeroFactura: 'FVBR315',
      estado: 'BORRADOR',
      proveedorId: 9,
      empresaId: 1,
      sucursalId: 1,
      fechaEmision: '2026-12-18',
      subtotal: 30000,
      descuento: 0,
      impuesto: 0,
      total: 30000,
      lineas: [],
    });

    // Single atomic batch learn call for only the newly paired manual line
    const learnReq = http.expectOne(`${environment.apiUrl}/v1/proveedores/9/homologaciones-xml/lote`);
    expect(learnReq.request.method).toBe('POST');
    expect(learnReq.request.body.items).toEqual([
      {
        productoId: 60,
        presentacionId: null,
        codigoExterno: null,
        descripcionXml: 'BRISA MANZANA 600ML',
        ultimoCosto: 10000,
      },
    ]);
    learnReq.flush([
      {
        idAlias: 91,
        proveedorId: 9,
        productoId: 60,
        skuProducto: 'BRISA-600',
        descripcionProducto: 'Agua Brisa Manzana 600ml',
        presentacionId: null,
        codigoExterno: null,
        descripcionXml: 'BRISA MANZANA 600ML',
        ultimoCosto: 10000,
        vecesUsado: 1,
        actualizadoEn: '2026-12-18T08:30:00',
      },
    ]);

    http.expectOne((r) => r.method === 'GET' && r.url === `${environment.apiUrl}/v1/compras`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });

    expect(component.notice()).toContain('1 equivalencia XML');
  });
});
