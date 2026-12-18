import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PosApi } from './pos-api';

describe('PosApi', () => {
  let api: PosApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PosApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('looks up a scanned barcode through the existing product endpoint', () => {
    let result: unknown;
    api.findProductByBarcode('7501234567890').subscribe((value) => result = value);
    const request = http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7501234567890`);
    expect(request.request.method).toBe('GET');
    request.flush({ id: 4, sku: 'SKU-4', descripcion: 'Producto', activo: true });
    expect(result).toMatchObject({ id: 4, sku: 'SKU-4' });
  });

  it('opens a cash session with the real entered register id and opening balance', () => {
    api.openSession(12, 50000, 7).subscribe();
    const request = http.expectOne((candidate) => candidate.url === `${environment.apiUrl}/v1/cajas/sesiones` && candidate.params.get('usuarioId') === '7');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ cajaId: 12, saldoInicial: 50000 });
    request.flush({ id: 9, cajaId: 12, sucursalId: 3, estado: 'ABIERTA' });
  });

  it('requests recent movements for the active session using the existing route', () => {
    api.movements(9, 7).subscribe();
    const request = http.expectOne((candidate) => candidate.url === `${environment.apiUrl}/v1/cajas/sesiones/9/movimientos` && candidate.params.get('usuarioId') === '7');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('0');
    request.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 });
  });

  it('requests a server-side sale quote through POST /v1/ventas/cotizar', () => {
    api.quoteSale({
      empresaId: 1,
      sucursalId: 10,
      bodegaId: 20,
      lineas: [{ productoId: 4, presentacionId: null, cantidad: 2, descuento: 0 }],
    }).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ empresaId: 1, sucursalId: 10, bodegaId: 20 });
    request.flush({ cantidadTotal: 2, subtotal: 9000, descuento: 0, impuesto: 1710, total: 10710, lineas: [] });
  });

  it('submits checkout with Idempotency-Key header through POST /v1/ventas/checkout', () => {
    api.checkout({
      empresaId: 1,
      sucursalId: 10,
      bodegaId: 20,
      clienteId: null,
      consecutivo: null,
      tipoDocumento: 'POS',
      numeroDocumentoCliente: null,
      nombreClienteSnapshot: 'Consumidor final',
      cajaSesionId: 9,
      lineas: [{ productoId: 4, presentacionId: null, cantidad: 1, descuento: 0 }],
      pagos: [{ medioPagoId: 1, valor: 5000, referencia: null }],
      idempotencyKey: 'idem-123',
    }).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/v1/ventas/checkout`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('idem-123');
    request.flush({ id: 99, consecutivo: 'SUC1-1', estado: 'PAGADA', fechaVenta: '2026-12-16T09:00:00', subtotal: 5000, descuento: 0, impuesto: 0, total: 5000, lineas: [] });
  });

  it('forwards server-side search parameters to GET /v1/productos', () => {
    api.products(0, 20, 'arroz', true).subscribe();
    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/v1/productos` &&
        candidate.params.get('q') === 'arroz' &&
        candidate.params.get('activo') === 'true',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 });
  });

  it('creates a customer via POST /v1/clientes', () => {
    api.createCustomer({
      empresaId: 1,
      tipoDocumento: 'CC',
      numeroDocumento: '101010',
      nombre: 'Ana Gómez',
      correo: 'ana@ejemplo.co',
      telefono: null,
      direccion: null,
      activo: true,
    }).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/v1/clientes`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ numeroDocumento: '101010', correo: 'ana@ejemplo.co' });
    request.flush({ id: 5, empresaId: 1, tipoDocumento: 'CC', numeroDocumento: '101010', nombre: 'Ana Gómez', correo: 'ana@ejemplo.co', telefono: null, direccion: null, activo: true });
  });

  it('manages electronic billing configuration, emission, and verification endpoints', () => {
    api.getElectronicBillingConfig().subscribe();
    const getCfg = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`);
    expect(getCfg.request.method).toBe('GET');
    getCfg.flush({ configurado: false, proveedor: 'LAFACTURA', ambiente: 'PRUEBAS', habilitado: false, credencialesConfiguradas: false });

    api.saveElectronicBillingConfig({
      proveedor: 'LAFACTURA',
      ambiente: 'PRUEBAS',
      urlApi: 'https://wrk.tas-la.com/facturacion.v30/invoice/',
      usuarioApi: 'usr',
      claveApi: 'secret',
      prefijoDefecto: 'SETP',
      ciudadDefecto: 'Bogotá',
      codigoMunicipioDefecto: '11001',
      notaDefecto: null,
      habilitado: true,
      envioAutomatico: true,
    }).subscribe();
    const putCfg = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`);
    expect(putCfg.request.method).toBe('PUT');
    putCfg.flush({
      id: 1,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRUEBAS',
      urlApi: 'https://wrk.tas-la.com/facturacion.v30/invoice/',
      usuarioApi: 'usr',
      tieneClaveConfigurada: true,
      prefijoDefecto: 'SETP',
      ciudadDefecto: 'Bogotá',
      codigoMunicipioDefecto: '11001',
      notaDefecto: null,
      habilitado: true,
      envioAutomatico: true,
    });

    api.emitElectronicInvoice(55).subscribe();
    const emitReq = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/ventas/55/emitir`);
    expect(emitReq.request.method).toBe('POST');
    emitReq.flush({ id: 10, ventaId: 55, estado: 'ACEPTADA' });

    api.verifyElectronicDocument(10).subscribe();
    const verifyReq = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/documentos/10/verificar`);
    expect(verifyReq.request.method).toBe('POST');
    verifyReq.flush({ id: 10, ventaId: 55, estado: 'ACEPTADA' });
  });

  it('queries product stock for a warehouse via GET /v1/inventario/productos/{id}/bodegas/{warehouseId}', () => {
    let stock: unknown;
    api.productStock(1, 20).subscribe((value) => (stock = value));
    const req = http.expectOne(`${environment.apiUrl}/v1/inventario/productos/1/bodegas/20`);
    expect(req.request.method).toBe('GET');
    req.flush({ productoId: 1, bodegaId: 20, disponible: 5, costoPromedio: 3200 });
    expect(stock).toMatchObject({ productoId: 1, bodegaId: 20, disponible: 5 });
  });

  it('queries the active open cash session via GET /v1/cajas/sesiones/abierta', () => {
    let session: unknown;
    api.currentOpenSession().subscribe((value) => (session = value));
    const req = http.expectOne(`${environment.apiUrl}/v1/cajas/sesiones/abierta`);
    expect(req.request.method).toBe('GET');
    req.flush({ id: 2, cajaId: 1, codigoCaja: 'CAJA-01', sucursalId: 1, estado: 'ABIERTA', requiereCierreAnterior: false });
    expect(session).toMatchObject({ id: 2, estado: 'ABIERTA', requiereCierreAnterior: false });
  });
});
