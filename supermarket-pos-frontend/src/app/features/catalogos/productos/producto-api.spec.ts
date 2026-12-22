import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { BodegaApi } from '../../administracion/bodegas/bodega-api';
import { CajaApi } from '../../administracion/cajas/caja-api';
import { SucursalApi } from '../../administracion/sucursales/sucursal-api';
import { InventarioApi } from '../../inventario/inventario-api';
import { ProductoApi } from './producto-api';

describe('ProductoApi and admin status toggles', () => {
  let api: ProductoApi;
  let inventarioApi: InventarioApi;
  let sucursalApi: SucursalApi;
  let cajaApi: CajaApi;
  let bodegaApi: BodegaApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ProductoApi);
    inventarioApi = TestBed.inject(InventarioApi);
    sucursalApi = TestBed.inject(SucursalApi);
    cajaApi = TestBed.inject(CajaApi);
    bodegaApi = TestBed.inject(BodegaApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('forwards server-side filters to GET /v1/productos', () => {
    api.listar({ page: 1, size: 20, q: 'leche', activo: true, categoriaId: 4, marcaId: 2 }).subscribe();
    const req = http.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/v1/productos` &&
        r.params.get('page') === '1' &&
        r.params.get('size') === '20' &&
        r.params.get('q') === 'leche' &&
        r.params.get('activo') === 'true' &&
        r.params.get('categoriaId') === '4' &&
        r.params.get('marcaId') === '2',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ content: [], totalElements: 0, totalPages: 0, number: 1, size: 20 });
  });

  it('loads price history and agrupaciones from dedicated REST endpoints', () => {
    api.historialPrecios(15).subscribe();
    const historyReq = http.expectOne(`${environment.apiUrl}/v1/productos/15/precios`);
    expect(historyReq.request.method).toBe('GET');
    historyReq.flush([]);

    api.listarAgrupaciones(0, 50).subscribe();
    const agrReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/agrupaciones` && r.params.get('size') === '50',
    );
    expect(agrReq.request.method).toBe('GET');
    agrReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 50 });
  });

  it('calls PATCH /{id}/activo for productos, sucursales, cajas and bodegas', () => {
    api.cambiarEstado(9, false).subscribe();
    const pReq = http.expectOne((r) => r.url === `${environment.apiUrl}/v1/productos/9/activo` && r.params.get('activo') === 'false');
    expect(pReq.request.method).toBe('PATCH');
    pReq.flush(null);

    sucursalApi.cambiarEstado(3, 1, false).subscribe();
    const sReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/sucursales/3/activo` && r.params.get('empresaId') === '1' && r.params.get('activo') === 'false',
    );
    expect(sReq.request.method).toBe('PATCH');
    sReq.flush({});

    cajaApi.cambiarEstado(5, 1, true).subscribe();
    const cReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/cajas/5/activo` && r.params.get('empresaId') === '1' && r.params.get('activo') === 'true',
    );
    expect(cReq.request.method).toBe('PATCH');
    cReq.flush({});

    bodegaApi.cambiarEstado(7, false).subscribe();
    const bReq = http.expectOne((r) => r.url === `${environment.apiUrl}/v1/bodegas/7/activo` && r.params.get('activo') === 'false');
    expect(bReq.request.method).toBe('PATCH');
    bReq.flush({});
  });

  it('calls compound creation, availability, assemble and decompose REST endpoints', () => {
    api
      .crearCompuesto({
        sku: '1017',
        descripcion: 'Ancheta 1',
        nombreFactura: null,
        marcaId: null,
        categoriaId: null,
        agrupacionId: null,
        medidaInventarioId: 1,
        precioVenta: 45000,
        motivoPrecio: null,
        bodegaId: 1,
        cantidadInicial: 8,
        observacionArmado: null,
        codigosBarras: [],
        impuestos: [],
        componentes: [
          { productoHijoId: 1015, cantidad: 1 },
          { productoHijoId: 1016, cantidad: 1 },
        ],
      })
      .subscribe();
    const createReq = http.expectOne(`${environment.apiUrl}/v1/productos/compuestos`);
    expect(createReq.request.method).toBe('POST');
    createReq.flush({ id: 1017, sku: '1017', esCompuesto: true });

    inventarioApi.disponibilidadCompuesto(1017, 1).subscribe();
    const dispReq = http.expectOne(`${environment.apiUrl}/v1/inventario/compuestos/1017/bodegas/1/disponibilidad`);
    expect(dispReq.request.method).toBe('GET');
    dispReq.flush({ productoId: 1017, unidadesArmadas: 8, maximoAdicionalArmable: 0, componentes: [] });

    inventarioApi.armarCompuesto(1017, { bodegaId: 1, cantidad: 2, observacion: null }).subscribe();
    const armReq = http.expectOne(`${environment.apiUrl}/v1/inventario/compuestos/1017/armar`);
    expect(armReq.request.method).toBe('POST');
    armReq.flush({ id: 1, tipoOperacion: 'ARMADO', cantidad: 2 });

    inventarioApi.descomponerCompuesto(1017, { bodegaId: 1, cantidad: 3, observacion: 'Liberar' }).subscribe();
    const descReq = http.expectOne(`${environment.apiUrl}/v1/inventario/compuestos/1017/descomponer`);
    expect(descReq.request.method).toBe('POST');
    descReq.flush({ id: 2, tipoOperacion: 'DESARMADO', cantidad: 3 });
  });
});
