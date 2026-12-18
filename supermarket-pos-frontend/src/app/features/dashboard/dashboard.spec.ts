import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { provideEchartsCore } from 'ngx-echarts';
import { AuthSession } from '../../core/services/auth-session';
import { Dashboard } from './dashboard';

echarts.use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

describe('Dashboard', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    window.sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideEchartsCore({ echarts }),
      ],
    }).compileComponents();

    const authSession = TestBed.inject(AuthSession);
    authSession.start(
      {
        access_token: 'header.eyJleHAiOjk5OTk5OTk5OTl9.sig',
        refresh_token: 'refresh-token',
        getModeDTO: null,
        idUser: 1,
        expired: false,
        getModuleDTO: [
          {
            idModulo: 3,
            moduloName: 'Caja',
            commercialDescription: 'POS',
            title: 'Caja',
            path: '/ventas',
            icon: 'pi-wallet',
            subModuleDTOList: [],
          },
          {
            idModulo: 4,
            moduloName: 'Compras',
            commercialDescription: 'Compras',
            title: 'Compras',
            path: '/compras',
            icon: 'pi-bag',
            subModuleDTOList: [],
          },
        ],
      },
      'admin@pos.test',
    );

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    window.sessionStorage.clear();
  });

  it('loads real KPIs, filters quick links by permissions, and reloads when switching period', () => {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();

    const req7 = httpMock.expectOne(
      (req) => req.url.endsWith('/v1/dashboard/resumen') && req.params.get('dias') === '7',
    );
    req7.flush({
      diasPeriodo: 7,
      generadoEn: '2026-12-17T21:40:00',
      ventasHoy: 150000,
      transaccionesHoy: 3,
      ticketPromedioHoy: 50000,
      ventasPeriodo: 620000,
      transaccionesPeriodo: 12,
      cajasAbiertas: 1,
      productosSinStock: 2,
      lotesPorVencer30Dias: 1,
      cuentasPorPagarPendiente: 400000,
      cuentasPorPagarVencido: 120000,
      cuentasPorPagarVencidas: 1,
      serieVentas: [
        { fecha: '2026-12-16', total: 470000, transacciones: 9 },
        { fecha: '2026-12-17', total: 150000, transacciones: 3 },
      ],
      ventasPorMedioPago: [
        { codigo: 'EFECTIVO', descripcion: 'Efectivo', cantidad: 8, total: 420000 },
        { codigo: 'QR', descripcion: 'Pago QR', cantidad: 4, total: 200000 },
      ],
      topProductos: [
        { productoId: 1, sku: '7701', descripcion: 'Leche Entera', cantidad: 15, total: 90000 },
      ],
    });
    fixture.detectChanges();

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Leche Entera');
    expect(html).toContain('Caja registradora (Ventas)');
    expect(html).toContain('Cuentas por pagar');
    // User does NOT have /inventario or /productos permission, so they must not appear in quick links
    expect(html).not.toContain('Catálogo, precios e impuestos');

    // Switch to 30 days
    const cmp = fixture.componentInstance as unknown as { selectPeriod: (d: 7 | 14 | 30) => void };
    cmp.selectPeriod(30);

    const req30 = httpMock.expectOne(
      (req) => req.url.endsWith('/v1/dashboard/resumen') && req.params.get('dias') === '30',
    );
    req30.flush({
      diasPeriodo: 30,
      generadoEn: '2026-12-17T21:41:00',
      ventasHoy: 150000,
      transaccionesHoy: 3,
      ticketPromedioHoy: 50000,
      ventasPeriodo: 1800000,
      transaccionesPeriodo: 40,
      cajasAbiertas: 1,
      productosSinStock: 2,
      lotesPorVencer30Dias: 1,
      cuentasPorPagarPendiente: 400000,
      cuentasPorPagarVencido: 120000,
      cuentasPorPagarVencidas: 1,
      serieVentas: [],
      ventasPorMedioPago: [],
      topProductos: [],
    });
  });
});
