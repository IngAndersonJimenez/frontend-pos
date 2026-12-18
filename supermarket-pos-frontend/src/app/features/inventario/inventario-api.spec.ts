import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { InventarioApi } from './inventario-api';

describe('InventarioApi', () => {
  let api: InventarioApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(InventarioApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('queries warehouse stock with search and stock filters', () => {
    api.consultarBodega(1, { q: 'leche', soloConStock: true, page: 0, size: 15 }).subscribe();
    const req = http.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/v1/inventario/bodegas/1` &&
        r.params.get('q') === 'leche' &&
        r.params.get('soloConStock') === 'true',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 15 });
  });

  it('queries warehouse lots filtered by expiration days', () => {
    api.lotesBodega(1, { diasVencimiento: 30, soloDisponibles: true, page: 0, size: 15 }).subscribe();
    const req = http.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/v1/inventario/bodegas/1/lotes` &&
        r.params.get('diasVencimiento') === '30' &&
        r.params.get('soloDisponibles') === 'true',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 15 });
  });

  it('submits an inventory adjustment via POST /v1/inventario/ajustes', () => {
    api
      .ajustar({
        productoId: 1,
        bodegaId: 1,
        cantidad: 20,
        entrada: true,
        costoUnitario: 3500,
        observacion: 'Carga inicial',
        numeroLote: null,
        fechaFabricacion: null,
        fechaVencimiento: null,
      })
      .subscribe();
    const req = http.expectOne(`${environment.apiUrl}/v1/inventario/ajustes`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ productoId: 1, bodegaId: 1, cantidad: 20, entrada: true });
    req.flush({ productoId: 1, bodegaId: 1, disponible: 20, costoPromedio: 3500 });
  });
});
