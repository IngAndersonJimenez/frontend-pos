import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AuthSession } from '../../../core/services/auth-session';
import { Checkout } from './checkout';
import { PosSession } from '../services/pos-session';

describe('Checkout POS E2E flow', () => {
  let http: HttpTestingController;
  let posSession: PosSession;
  let authSession: AuthSession;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Checkout],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    posSession = TestBed.inject(PosSession);
    authSession = TestBed.inject(AuthSession);

    posSession.set({
      companyId: 1,
      warehouseId: 20,
      session: {
        id: 77,
        cajaId: 5,
        codigoCaja: 'CAJA-01',
        sucursalId: 10,
        estado: 'ABIERTA',
        apertura: new Date().toISOString(),
        cierre: null,
        saldoInicial: 100000,
        efectivoEsperado: null,
        efectivoContado: null,
        diferencia: null,
      },
    });
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('quotes on the server, submits checkout with mixed payments, and renders confirmed receipt', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    const methodsReq = http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`);
    methodsReq.flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
        { id: 2, codigo: 'TARJETA_DEBITO', descripcion: 'Tarjeta débito', requiereReferencia: true, activo: true },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const component = fixture.componentInstance as unknown as {
      addByCode(code: string): void;
      openCheckoutModal(): void;
      addPaymentRow(): void;
      submitCheckout(): void;
      paymentRows: Array<{ id: number; medioPagoId: number | null; valor: number | null; referencia: string }>;
      canSubmitCheckout: boolean;
      lastReceipt: { sale: { consecutivo: string; total: number | string } } | null;
      lines: unknown[];
    };

    component.addByCode('7701234567890');
    const barcodeReq = http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7701234567890`);
    barcodeReq.flush({
      id: 100,
      sku: 'SKU-100',
      descripcion: 'Aceite 1L',
      nombreFactura: 'Aceite 1L',
      precioVenta: 10000,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/100/bodegas/20`).flush({
      productoId: 100,
      bodegaId: 20,
      disponible: 10,
      costoPromedio: 7500,
    });
    expect(component.lines).toHaveLength(1);

    (component as unknown as { paidValue: number | null }).paidValue = 12000;
    component.openCheckoutModal();
    fixture.detectChanges();

    const customersReq = http.expectOne((req) => req.url === `${environment.apiUrl}/v1/clientes`);
    customersReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 });

    const quoteReq = http.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`);
    expect(quoteReq.request.method).toBe('POST');
    quoteReq.flush({
      cantidadTotal: 1,
      subtotal: 10000,
      descuento: 0,
      impuesto: 1900,
      total: 11900,
      lineas: [],
    });

    expect(component.paymentRows).toHaveLength(1);
    expect(component.paymentRows[0].valor).toBe(11900);
    expect(component.canSubmitCheckout).toBe(true);

    // Split payment into Cash (5900) + Debit Card (6000) requiring reference
    component.paymentRows[0].valor = 5900;
    component.addPaymentRow();
    expect(component.paymentRows[1].medioPagoId).toBe(2);
    expect(component.paymentRows[1].valor).toBe(6000);
    // Missing required reference blocks checkout
    expect(component.canSubmitCheckout).toBe(false);

    component.paymentRows[1].referencia = 'AUTH-9988';
    expect(component.canSubmitCheckout).toBe(true);

    component.submitCheckout();
    const checkoutReq = http.expectOne(`${environment.apiUrl}/v1/ventas/checkout`);
    expect(checkoutReq.request.method).toBe('POST');
    expect(checkoutReq.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(checkoutReq.request.body).toMatchObject({
      empresaId: 1,
      sucursalId: 10,
      bodegaId: 20,
      cajaSesionId: 77,
      consecutivo: null,
      pagos: [
        { medioPagoId: 1, valor: 5900, referencia: null },
        { medioPagoId: 2, valor: 6000, referencia: 'AUTH-9988' },
      ],
    });

    checkoutReq.flush({
      id: 501,
      consecutivo: 'SUC1-1',
      estado: 'PAGADA',
      fechaVenta: '2026-12-16T09:10:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 1900,
      total: 11900,
      lineas: [],
    });

    expect(component.lines).toHaveLength(0);
    expect(component.lastReceipt?.sale.consecutivo).toBe('SUC1-1');
  });

  it('requires document, name, and email for electronic invoice, creates customer, checks out, and emits DIAN invoice', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const component = fixture.componentInstance as unknown as {
      addByCode(code: string): void;
      openCheckoutModal(): void;
      setElectronicInvoice(enabled: boolean): void;
      submitCheckout(): void;
      feDocumentType: string;
      feDocumentNumber: string;
      feCustomerName: string;
      feCustomerEmail: string;
      canSubmitCheckout: boolean;
      electronicDataValid: boolean;
      lastReceipt: {
        documentType: string;
        sale: { id: number; consecutivo: string };
        electronicDocument: { estado: string; cufe: string | null } | null;
        electronicWarning: string | null;
      } | null;
    };

    component.addByCode('7701234567890');
    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7701234567890`).flush({
      id: 100,
      sku: 'SKU-100',
      descripcion: 'Aceite 1L',
      nombreFactura: 'Aceite 1L',
      precioVenta: 10000,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/100/bodegas/20`).flush({
      productoId: 100,
      bodegaId: 20,
      disponible: 10,
      costoPromedio: 7500,
    });

    (component as unknown as { paidValue: number | null }).paidValue = 12000;
    component.openCheckoutModal();
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/clientes`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });
    http.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`).flush({
      cantidadTotal: 1,
      subtotal: 10000,
      descuento: 0,
      impuesto: 1900,
      total: 11900,
      lineas: [],
    });

    // Enable Facturación Electrónica -> blocks checkout until buyer fields are valid
    component.setElectronicInvoice(true);
    expect(component.electronicDataValid).toBe(false);
    expect(component.canSubmitCheckout).toBe(false);

    component.feDocumentType = 'CC';
    component.feDocumentNumber = '1020304050';
    component.feCustomerName = 'María Pérez';
    component.feCustomerEmail = 'correo-invalido';
    expect(component.electronicDataValid).toBe(false);
    expect(component.canSubmitCheckout).toBe(false);

    component.feCustomerEmail = 'maria.perez@ejemplo.co';
    expect(component.electronicDataValid).toBe(true);
    expect(component.canSubmitCheckout).toBe(true);

    component.submitCheckout();

    // Pre-create lookup verifies the document does not already exist in the company
    const lookupClientReq = http.expectOne(
      (req) =>
        req.method === 'GET' &&
        req.url === `${environment.apiUrl}/v1/clientes` &&
        req.params.get('q') === '1020304050',
    );
    lookupClientReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 });

    const createClientReq = http.expectOne(
      (req) => req.method === 'POST' && req.url === `${environment.apiUrl}/v1/clientes`,
    );
    expect(createClientReq.request.body).toMatchObject({
      empresaId: 1,
      tipoDocumento: 'CC',
      numeroDocumento: '1020304050',
      nombre: 'María Pérez',
      correo: 'maria.perez@ejemplo.co',
      activo: true,
    });
    createClientReq.flush({
      id: 88,
      empresaId: 1,
      tipoDocumento: 'CC',
      numeroDocumento: '1020304050',
      nombre: 'María Pérez',
      correo: 'maria.perez@ejemplo.co',
      telefono: null,
      direccion: null,
      activo: true,
    });

    const checkoutReq = http.expectOne(`${environment.apiUrl}/v1/ventas/checkout`);
    expect(checkoutReq.request.method).toBe('POST');
    expect(checkoutReq.request.body).toMatchObject({
      clienteId: 88,
      tipoDocumento: 'FACTURA_ELECTRONICA',
      numeroDocumentoCliente: '1020304050',
      nombreClienteSnapshot: 'María Pérez',
    });
    checkoutReq.flush({
      id: 702,
      consecutivo: 'FE-1',
      estado: 'PAGADA',
      fechaVenta: '2026-12-17T10:00:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 1900,
      total: 11900,
      lineas: [],
    });

    const emitReq = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/ventas/702/emitir`);
    expect(emitReq.request.method).toBe('POST');
    emitReq.flush({
      id: 41,
      ventaId: 702,
      consecutivoVenta: 'FE-1',
      proveedor: 'LAFACTURA',
      tipoDocumento: 'FACTURA_ELECTRONICA',
      prefijo: 'SETP',
      numeroDocumento: 'SETP1',
      estado: 'ACEPTADA',
      tascode: 'TAS-999',
      cufe: 'cufe-abc-123',
      codigoRespuesta: '200',
      mensajeRespuesta: 'OK',
      intentos: 1,
      fechaEnvio: '2026-12-17T10:00:01',
      fechaValidacion: '2026-12-17T10:00:02',
    });

    expect(component.lastReceipt?.documentType).toBe('FACTURA_ELECTRONICA');
    expect(component.lastReceipt?.electronicDocument?.estado).toBe('ACEPTADA');
    expect(component.lastReceipt?.electronicDocument?.cufe).toBe('cufe-abc-123');
    expect(component.lastReceipt?.electronicWarning).toBeNull();
  });

  it('preserves confirmed sale and allows retry when electronic emission fails', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const component = fixture.componentInstance as unknown as {
      addByCode(code: string): void;
      openCheckoutModal(): void;
      setElectronicInvoice(enabled: boolean): void;
      submitCheckout(): void;
      retryElectronicEmission(): void;
      feDocumentNumber: string;
      feCustomerName: string;
      feCustomerEmail: string;
      lastReceipt: {
        sale: { id: number; consecutivo: string };
        electronicDocument: { estado: string; cufe: string | null } | null;
        electronicWarning: string | null;
      } | null;
    };

    component.addByCode('7701234567890');
    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7701234567890`).flush({
      id: 100,
      sku: 'SKU-100',
      descripcion: 'Aceite 1L',
      nombreFactura: 'Aceite 1L',
      precioVenta: 10000,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/100/bodegas/20`).flush({
      productoId: 100,
      bodegaId: 20,
      disponible: 10,
      costoPromedio: 7500,
    });

    (component as unknown as { paidValue: number | null }).paidValue = 10000;
    component.openCheckoutModal();
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/clientes`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });
    http.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`).flush({
      cantidadTotal: 1,
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [],
    });

    component.setElectronicInvoice(true);
    component.feDocumentNumber = '900111222';
    component.feCustomerName = 'Comercializadora SAS';
    component.feCustomerEmail = 'facturas@comercializadora.co';
    component.submitCheckout();

    http.expectOne(
      (req) =>
        req.method === 'GET' &&
        req.url === `${environment.apiUrl}/v1/clientes` &&
        req.params.get('q') === '900111222',
    ).flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 });

    http.expectOne(
      (req) => req.method === 'POST' && req.url === `${environment.apiUrl}/v1/clientes`,
    ).flush({
      id: 90,
      empresaId: 1,
      tipoDocumento: 'CC',
      numeroDocumento: '900111222',
      nombre: 'Comercializadora SAS',
      correo: 'facturas@comercializadora.co',
      telefono: null,
      direccion: null,
      activo: true,
    });

    http.expectOne(`${environment.apiUrl}/v1/ventas/checkout`).flush({
      id: 703,
      consecutivo: 'FE-2',
      estado: 'PAGADA',
      fechaVenta: '2026-12-17T10:05:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [],
    });

    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/ventas/703/emitir`).flush(
      { message: 'Credenciales no configuradas' },
      { status: 409, statusText: 'Conflict' },
    );

    expect(component.lastReceipt?.sale.consecutivo).toBe('FE-2');
    expect(component.lastReceipt?.electronicDocument).toBeNull();
    expect(component.lastReceipt?.electronicWarning).toContain('Credenciales no configuradas');

    // Retry succeeds cleanly
    component.retryElectronicEmission();
    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/ventas/703/emitir`).flush({
      id: 42,
      ventaId: 703,
      consecutivoVenta: 'FE-2',
      proveedor: 'LAFACTURA',
      tipoDocumento: 'FACTURA_ELECTRONICA',
      prefijo: 'SETP',
      numeroDocumento: 'SETP2',
      estado: 'ACEPTADA',
      tascode: 'TAS-1000',
      cufe: 'cufe-retry-ok',
      codigoRespuesta: '200',
      mensajeRespuesta: 'OK',
      intentos: 2,
      fechaEnvio: '2026-12-17T10:06:00',
      fechaValidacion: '2026-12-17T10:06:01',
    });

    expect(component.lastReceipt?.electronicDocument?.estado).toBe('ACEPTADA');
    expect(component.lastReceipt?.electronicDocument?.cufe).toBe('cufe-retry-ok');
    expect(component.lastReceipt?.electronicWarning).toBeNull();
  });

  it('reuses an existing customer found by document instead of calling POST /v1/clientes', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const component = fixture.componentInstance as unknown as {
      addByCode(code: string): void;
      openCheckoutModal(): void;
      setElectronicInvoice(enabled: boolean): void;
      submitCheckout(): void;
      feDocumentType: string;
      feDocumentNumber: string;
      feCustomerName: string;
      feCustomerEmail: string;
      lastReceipt: { sale: { consecutivo: string } } | null;
    };

    component.addByCode('7701234567890');
    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7701234567890`).flush({
      id: 100,
      sku: 'SKU-100',
      descripcion: 'Aceite 1L',
      nombreFactura: 'Aceite 1L',
      precioVenta: 10000,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/100/bodegas/20`).flush({
      productoId: 100,
      bodegaId: 20,
      disponible: 10,
      costoPromedio: 7500,
    });

    (component as unknown as { paidValue: number | null }).paidValue = 10000;
    component.openCheckoutModal();
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/clientes`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });
    http.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`).flush({
      cantidadTotal: 1,
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [],
    });

    component.setElectronicInvoice(true);
    component.feDocumentType = 'CC';
    component.feDocumentNumber = '1020304050';
    component.feCustomerName = 'Cliente Existente';
    component.feCustomerEmail = 'existente@ejemplo.co';
    component.submitCheckout();

    // Lookup finds the existing client in DB -> must NOT POST /v1/clientes
    http.expectOne(
      (req) =>
        req.method === 'GET' &&
        req.url === `${environment.apiUrl}/v1/clientes` &&
        req.params.get('q') === '1020304050',
    ).flush({
      content: [
        {
          id: 33,
          empresaId: 1,
          tipoDocumento: 'CC',
          numeroDocumento: '1020304050',
          nombre: 'Cliente Existente',
          correo: 'existente@ejemplo.co',
          telefono: null,
          direccion: null,
          activo: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    http.expectNone((req) => req.method === 'POST' && req.url === `${environment.apiUrl}/v1/clientes`);

    const checkoutReq = http.expectOne(`${environment.apiUrl}/v1/ventas/checkout`);
    expect(checkoutReq.request.body).toMatchObject({
      clienteId: 33,
      tipoDocumento: 'FACTURA_ELECTRONICA',
    });
    checkoutReq.flush({
      id: 704,
      consecutivo: 'FE-3',
      estado: 'PAGADA',
      fechaVenta: '2026-12-17T10:15:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [],
    });

    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/ventas/704/emitir`).flush({
      id: 43,
      facturaVentaId: 704,
      consecutivoVenta: 'FE-3',
      proveedor: 'LAFACTURA',
      estado: 'ACEPTADA',
      cufe: 'cufe-existing-client',
    });

    expect(component.lastReceipt?.sale.consecutivo).toBe('FE-3');
  });

  it('blocks adding a product immediately when warehouse stock is zero or insufficient', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const component = fixture.componentInstance as unknown as {
      addByCode(code: string): void;
      addByName(name: string): void;
      changeQuantity(id: number, value: number): void;
      lines: Array<{ product: { id: number }; quantity: number; availableStock?: number | null }>;
      message: string;
      hasError: boolean;
    };

    // 1) Barcode scan with 0 stock -> rejected before entering cart
    component.addByCode('7702177022245');
    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7702177022245`).flush({
      id: 1,
      sku: '7702177022245',
      descripcion: 'Leche Entera',
      nombreFactura: 'Leche Entera',
      precioVenta: 5000,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/1/bodegas/20`).flush({
      productoId: 1,
      bodegaId: 20,
      disponible: 0,
      costoPromedio: 0,
    });

    expect(component.lines).toHaveLength(0);
    expect(component.hasError).toBe(true);
    expect(component.message).toContain('no registra inventario disponible');

    // 2) Name search with disponible = 1 -> adds 1 unit, blocks exceeding stock
    component.addByName('Arroz');
    http.expectOne(
      (req) =>
        req.url === `${environment.apiUrl}/v1/productos` && req.params.get('q') === 'Arroz',
    ).flush({
      content: [
        {
          id: 2,
          sku: 'SKU-ARROZ',
          descripcion: 'Arroz 1Kg',
          nombreFactura: 'Arroz 1Kg',
          precioVenta: 4200,
          permiteFraccion: false,
          activo: true,
          impuestos: [],
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/2/bodegas/20`).flush({
      productoId: 2,
      bodegaId: 20,
      disponible: 1,
      costoPromedio: 3000,
    });

    expect(component.lines).toHaveLength(1);
    expect(component.lines[0].availableStock).toBe(1);
    expect(component.hasError).toBe(false);

    // Trying to increase quantity to 2 in cart is blocked immediately
    component.changeQuantity(2, 2);
    expect(component.lines[0].quantity).toBe(1);
    expect(component.hasError).toBe(true);
    expect(component.message).toContain('Stock insuficiente');
  });

  it('auto-recovers an already open cash session from the backend when local storage is empty', () => {
    posSession.clear();
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });

    const openSessionReq = http.expectOne(`${environment.apiUrl}/v1/cajas/sesiones/abierta`);
    expect(openSessionReq.request.method).toBe('GET');
    openSessionReq.flush({
      id: 2,
      cajaId: 1,
      codigoCaja: 'CAJA-01',
      sucursalId: 1,
      estado: 'ABIERTA',
      apertura: new Date().toISOString(),
      cierre: null,
      saldoInicial: 50000,
      efectivoEsperado: null,
      efectivoContado: null,
      diferencia: null,
      requiereCierreAnterior: false,
    });

    const warehousesReq = http.expectOne(
      (req) => req.url === `${environment.apiUrl}/v1/bodegas` && req.params.get('sucursalId') === '1',
    );
    warehousesReq.flush([
      { id: 1, sucursalId: 1, codigo: 'BD001', nombre: 'Bodega Principal', activo: true },
    ]);

    expect(posSession.current()?.session.id).toBe(2);
    expect(posSession.current()?.warehouseId).toBe(1);
  });

  it('blocks register operations when the open session requires prior-day closing', () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    posSession.set({
      companyId: 1,
      warehouseId: 1,
      session: {
        id: 2,
        cajaId: 1,
        codigoCaja: 'CAJA-01',
        sucursalId: 1,
        estado: 'ABIERTA',
        apertura: yesterday,
        cierre: null,
        saldoInicial: 50000,
        efectivoEsperado: null,
        efectivoContado: null,
        diferencia: null,
        requiereCierreAnterior: true,
      },
    });

    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });

    const component = fixture.componentInstance as unknown as {
      sessionRequiresPriorClose: boolean;
      canOperateRegister: boolean;
      addByCode(code: string): void;
    };

    expect(component.sessionRequiresPriorClose).toBe(true);
    expect(component.canOperateRegister).toBe(false);
    // Attempting to scan while prior-day closing is pending must not trigger product lookup
    component.addByCode('7701234567890');
    http.expectNone(`${environment.apiUrl}/v1/productos/codigo-barras/7701234567890`);
  });

  it('grants child route /ventas/control-caja when user has permission for /ventas', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const payload = btoa(JSON.stringify({ exp })).replace(/=/g, '');
    authSession.start(
      {
        access_token: `h.${payload}.s`,
        getModeDTO: null,
        idUser: 1,
        expired: false,
        getModuleDTO: [
          {
            idModulo: 3,
            moduloName: 'Ventas',
            commercialDescription: 'Ventas',
            title: 'Ventas',
            path: '/ventas',
            icon: 'sales',
            subModuleDTOList: [],
          },
        ],
      },
      'cajero@empresa.com',
    );

    expect(authSession.hasModulePermission('/ventas')).toBe(true);
    expect(authSession.hasModulePermission('/ventas/control-caja')).toBe(true);
    expect(authSession.hasModulePermission('/compras')).toBe(false);
  });

  it('rounds cash payable to $50 COP multiples (13387.5 -> 13400, change 6600) and displays Estimado before Valor pagado', async () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const comp = fixture.componentInstance as unknown as {
      addByCode(code: string): void;
      openCheckoutModal(): void;
      paidValue: number | null;
      estimatedTotal: number;
      estimatedCashTotal: number;
      changeValue: number;
      cashPayableTotal: number;
      cashReceived: number | null;
      modalCashChange: number;
    };

    const iva19 = {
      impuestoId: 1,
      codigo: 'IVA19',
      descripcion: 'IVA 19%',
      porcentaje: 19,
      tipo: 'PORCENTAJE',
      valorEspecifico: null,
      incluidoEnPrecio: false,
      activo: true,
    };

    comp.addByCode('2023');
    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/2023`).flush({
      id: 2,
      sku: '2023',
      descripcion: 'Producto 1',
      nombreFactura: 'Producto 1',
      precioVenta: 6250,
      permiteFraccion: false,
      activo: true,
      impuestos: [iva19],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/2/bodegas/20`).flush({
      productoId: 2,
      bodegaId: 20,
      disponible: 100,
      costoPromedio: 5000,
    });

    comp.addByCode('7702177022245');
    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7702177022245`).flush({
      id: 3,
      sku: '7702177022245',
      descripcion: 'Leche Entera',
      nombreFactura: 'Leche Entera',
      precioVenta: 5000,
      permiteFraccion: false,
      activo: true,
      impuestos: [iva19],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/3/bodegas/20`).flush({
      productoId: 3,
      bodegaId: 20,
      disponible: 100,
      costoPromedio: 4000,
    });

    // Finalizar venta must stay disabled while paidValue is empty or lower than estimatedCashTotal (13400)
    await fixture.whenStable();
    const finalizeBtn = fixture.nativeElement.querySelector('button.checkout-button') as HTMLButtonElement;
    const paidInput = fixture.nativeElement.querySelector('.dock-paid input') as HTMLInputElement;
    expect(finalizeBtn.disabled).toBe(true);

    paidInput.value = '13350';
    paidInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(finalizeBtn.disabled).toBe(true);

    paidInput.value = '20000';
    paidInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(finalizeBtn.disabled).toBe(false);

    expect(comp.estimatedTotal).toBe(13387.5);
    expect(comp.estimatedCashTotal).toBe(13400);
    expect(comp.changeValue).toBe(6600);

    // Dock order: Estimado must appear before Valor pagado
    const dockText = (fixture.nativeElement.querySelector('.checkout-dock') as HTMLElement).textContent ?? '';
    expect(dockText).toContain('Estimado:');
    expect(dockText).toContain('Valor pagado:');
    expect(dockText).not.toContain('Efectivo:');
    expect(dockText.indexOf('Estimado:')).toBeLessThan(dockText.indexOf('Valor pagado:'));

    // Modal checkout quote inherits $50 rounding for cash change while keeping exact fiscal quote
    comp.openCheckoutModal();
    fixture.detectChanges();
    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/clientes`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });
    http.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`).flush({
      cantidadTotal: 2,
      subtotal: 11250,
      descuento: 0,
      impuesto: 2137.5,
      total: 13387.5,
      lineas: [],
    });

    expect(comp.cashPayableTotal).toBe(13400);
    expect(comp.cashReceived).toBe(20000);
    expect(comp.modalCashChange).toBe(6600);
  });

  it('captures barcode scans globally when focus is outside the SKU input and does not hijack other inputs', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    const comp = fixture.componentInstance as unknown as {
      lines: Array<{ product: { sku: string } }>;
    };

    // Simulate scanner burst while focus is on document.body (outside #barcode)
    const barcode = '7701234567890';
    for (const ch of barcode) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }));
    }
    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    window.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(true);

    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/${barcode}`).flush({
      id: 201,
      sku: 'SKU-201',
      descripcion: 'Café Molido 500g',
      nombreFactura: 'Café Molido 500g',
      precioVenta: 12000,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/201/bodegas/20`).flush({
      productoId: 201,
      bodegaId: 20,
      disponible: 5,
      costoPromedio: 9000,
    });
    expect(comp.lines).toHaveLength(1);
    expect(comp.lines[0].product.sku).toBe('SKU-201');

    // Simulate typing + Enter inside another input (e.g. paidValue) -> must NOT trigger global lookup
    const paidInput = fixture.nativeElement.querySelector('.dock-paid input') as HTMLInputElement;
    for (const ch of '50000') {
      paidInput.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }));
    }
    paidInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    http.expectNone(`${environment.apiUrl}/v1/productos/codigo-barras/50000`);
  });

  it('captures barcode scans even when a button has focus and prevents accidental button click on Enter', () => {
    const fixture = TestBed.createComponent(Checkout);
    fixture.detectChanges();

    http.expectOne((req) => req.url === `${environment.apiUrl}/v1/medios-pago`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 100,
    });

    const historyBtn = fixture.nativeElement.querySelector('.focus-button') as HTMLButtonElement;
    const barcode = '7709998887776';
    for (const ch of barcode) {
      historyBtn.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }));
    }
    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    historyBtn.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(true);

    http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/${barcode}`).flush({
      id: 202,
      sku: 'SKU-202',
      descripcion: 'Azúcar 1Kg',
      nombreFactura: 'Azúcar 1Kg',
      precioVenta: 4500,
      permiteFraccion: false,
      activo: true,
      impuestos: [],
    });
    http.expectOne(`${environment.apiUrl}/v1/inventario/productos/202/bodegas/20`).flush({
      productoId: 202,
      bodegaId: 20,
      disponible: 8,
      costoPromedio: 3200,
    });
  });
});
