import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CuentasPorPagarPage } from './cuentas-por-pagar-page';

describe('CuentasPorPagarPage', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CuentasPorPagarPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads summary + open accounts, registers a payment, and reverses it', () => {
    const fixture = TestBed.createComponent(CuentasPorPagarPage);
    fixture.detectChanges();

    httpMock.expectOne((req) => req.url.endsWith('/v1/cuentas-por-pagar/resumen')).flush({
      totalPendiente: 450000,
      totalVencido: 200000,
      cuentasAbiertas: 2,
      cuentasVencidas: 1,
      proximasAVencer7Dias: 1,
    });

    const listReq = httpMock.expectOne(
      (req) =>
        req.url.endsWith('/v1/cuentas-por-pagar') &&
        req.params.get('estado') === 'ABIERTAS' &&
        req.params.get('page') === '0',
    );
    const account = {
      id: 12,
      facturaCompraId: 40,
      numeroFactura: 'FV-9001',
      proveedorId: 3,
      proveedor: 'Distribuidora Sur',
      empresaId: 1,
      fechaEmision: '2026-12-01',
      fechaVencimiento: '2026-12-10',
      valorOriginal: 200000,
      saldoPendiente: 200000,
      estado: 'VENCIDA',
    };
    listReq.flush({
      content: [account],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });

    httpMock.expectOne((req) => req.url.endsWith('/v1/proveedores')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 200,
    });

    httpMock.expectOne((req) => req.url.endsWith('/v1/medios-pago')).flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
        { id: 4, codigo: 'TRANSFERENCIA', descripcion: 'Transferencia', requiereReferencia: true, activo: true },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 100,
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('FV-9001');
    expect(text).toContain('Distribuidora Sur');

    // Open full-page detail view
    const cmp = fixture.componentInstance as unknown as {
      openAccount: (a: typeof account) => void;
      paymentMethodId: number | null;
      paymentAmount: number | null;
      paymentReference: string;
      submitPayment: () => void;
      requestReverse: (p: { id: number; valorPagado: number }) => void;
      confirmReverse: () => void;
    };
    cmp.openAccount(account);

    httpMock.expectOne((req) => req.url.endsWith('/v1/cuentas-por-pagar/12')).flush(account);
    httpMock.expectOne((req) => req.url.endsWith('/v1/pagos-compra/cuentas/12')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 20,
    });

    // Register payment with Transferencia + reference
    cmp.paymentMethodId = 4;
    cmp.paymentAmount = 100000;
    cmp.paymentReference = 'TRF-8811';
    cmp.submitPayment();

    const payReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/pagos-compra'),
    );
    expect(payReq.request.body).toEqual({
      cuentaPorPagarId: 12,
      medioPagoId: 4,
      valorPagado: 100000,
      referencia: 'TRF-8811',
    });
    const savedPayment = {
      id: 77,
      cuentaPorPagarId: 12,
      facturaCompraId: 40,
      numeroFactura: 'FV-9001',
      medioPagoId: 4,
      codigoMedioPago: 'TRANSFERENCIA',
      valorPagado: 100000,
      fechaPago: '2026-12-17T21:30:00',
      referencia: 'TRF-8811',
      estado: 'CONFIRMADO',
      usuarioId: 1,
    };
    payReq.flush(savedPayment);

    httpMock.expectOne((req) => req.url.endsWith('/v1/cuentas-por-pagar/resumen')).flush({
      totalPendiente: 350000,
      totalVencido: 100000,
      cuentasAbiertas: 2,
      cuentasVencidas: 1,
      proximasAVencer7Dias: 1,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/cuentas-por-pagar/12')).flush({
      ...account,
      saldoPendiente: 100000,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/pagos-compra/cuentas/12')).flush({
      content: [savedPayment],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });

    // Reverse payment
    cmp.requestReverse(savedPayment);
    cmp.confirmReverse();

    const revReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/pagos-compra/77/reversar'),
    );
    revReq.flush({ ...savedPayment, estado: 'REVERSADO' });

    httpMock.expectOne((req) => req.url.endsWith('/v1/cuentas-por-pagar/resumen')).flush({
      totalPendiente: 450000,
      totalVencido: 200000,
      cuentasAbiertas: 2,
      cuentasVencidas: 1,
      proximasAVencer7Dias: 1,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/cuentas-por-pagar/12')).flush(account);
    httpMock.expectOne((req) => req.url.endsWith('/v1/pagos-compra/cuentas/12')).flush({
      content: [{ ...savedPayment, estado: 'REVERSADO' }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });
  });
});
