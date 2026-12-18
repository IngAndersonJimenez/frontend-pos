import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { ProveedorApi } from './proveedor-api';

describe('ProveedorApi', () => {
  let api: ProveedorApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProveedorApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('forwards search and active filter to GET /v1/proveedores', () => {
    api.listar({ q: 'lacteos', activo: true, page: 0, size: 15 }).subscribe();
    const req = http.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/v1/proveedores` &&
        r.params.get('q') === 'lacteos' &&
        r.params.get('activo') === 'true',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 15 });
  });

  it('associates a product code with a supplier via PUT /v1/proveedores/{id}/productos', () => {
    api
      .asociarProducto(7, {
        productoId: 1,
        codigoProductoProveedor: 'PROV-LECHE-1',
        presentacionId: null,
        costoReferencia: 2500,
        diasReposicion: 3,
        proveedorPreferido: true,
        activo: true,
      })
      .subscribe();
    const req = http.expectOne(`${environment.apiUrl}/v1/proveedores/7/productos`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({ productoId: 1, codigoProductoProveedor: 'PROV-LECHE-1' });
    req.flush(null);
  });

  it('calls XML homologation batch learn, suggest, list and delete endpoints', () => {
    api.listarHomologacionesXml(7, '160186').subscribe();
    const listReq = http.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/v1/proveedores/7/homologaciones-xml` &&
        r.params.get('q') === '160186',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush([]);

    api
      .aprenderHomologacionesXml(7, [
        {
          productoId: 50,
          presentacionId: null,
          codigoExterno: '160186',
          descripcionXml: 'FUZE DURAZNO 400ML',
          ultimoCosto: 14706,
        },
      ])
      .subscribe();
    const learnReq = http.expectOne(`${environment.apiUrl}/v1/proveedores/7/homologaciones-xml/lote`);
    expect(learnReq.request.method).toBe('POST');
    expect(learnReq.request.body.items).toHaveLength(1);
    learnReq.flush([]);

    api
      .sugerirHomologacionesXml(7, [
        { numeroLinea: '1', codigoExterno: '160186', codigoEstandar: null, descripcionXml: 'FUZE DURAZNO 400ML' },
      ])
      .subscribe();
    const suggestReq = http.expectOne(`${environment.apiUrl}/v1/proveedores/7/homologaciones-xml/sugerir`);
    expect(suggestReq.request.method).toBe('POST');
    suggestReq.flush([]);

    api.eliminarHomologacionXml(7, 99).subscribe();
    const delReq = http.expectOne(`${environment.apiUrl}/v1/proveedores/7/homologaciones-xml/99`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null);
  });
});
