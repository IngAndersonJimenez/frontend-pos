import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { SalesHistoryPage } from './sales-history-page';

describe('SalesHistoryPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SalesHistoryPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('lists sales, opens sale detail, and cancels a sale with reason', () => {
    const fixture = TestBed.createComponent(SalesHistoryPage);
    fixture.detectChanges();

    const listReq = http.expectOne((r) => r.url === `${environment.apiUrl}/v1/ventas`);
    expect(listReq.request.method).toBe('GET');
    listReq.flush({
      content: [
        {
          id: 10,
          sucursalId: 1,
          cajaSesionId: 2,
          consecutivo: 'POS-10',
          tipoDocumento: 'POS',
          estado: 'PAGADA',
          fechaVenta: '2026-12-17T16:40:00',
          nombreCliente: 'Consumidor final',
          documentoCliente: null,
          subtotal: 10000,
          descuento: 0,
          impuesto: 0,
          total: 10000,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });

    const component = fixture.componentInstance as unknown as {
      sales(): Array<{ id: number; consecutivo: string; estado: string }>;
      openDetail(s: unknown): void;
      detailSale(): { id: number; lineas: unknown[] } | null;
      openCancelModal(s: unknown): void;
      cancelReason: string;
      confirmCancel(): void;
      notice(): string;
    };

    expect(component.sales()).toHaveLength(1);
    component.openDetail(component.sales()[0]);

    const detailReq = http.expectOne(`${environment.apiUrl}/v1/ventas/10`);
    detailReq.flush({
      id: 10,
      consecutivo: 'POS-10',
      estado: 'PAGADA',
      fechaVenta: '2026-12-17T16:40:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [
        {
          id: 1,
          productoId: 1,
          sku: 'SKU-1',
          descripcion: 'Leche',
          cantidad: 2,
          cantidadBase: 2,
          precioUnitario: 5000,
          descuento: 0,
          impuesto: 0,
          total: 10000,
        },
      ],
    });
    expect(component.detailSale()?.lineas).toHaveLength(1);

    component.openCancelModal(component.sales()[0]);
    component.cancelReason = 'Error de cajero';
    component.confirmCancel();

    const cancelReq = http.expectOne(`${environment.apiUrl}/v1/ventas/10/anular`);
    expect(cancelReq.request.method).toBe('POST');
    expect(cancelReq.request.body).toEqual({ motivo: 'Error de cajero' });
    cancelReq.flush({
      id: 10,
      consecutivo: 'POS-10',
      estado: 'ANULADA',
      fechaVenta: '2026-12-17T16:40:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [],
    });

    // Reloads sales list after cancellation
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/ventas`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });

    expect(component.notice()).toContain('Venta POS-10 anulada correctamente');
  });
});
