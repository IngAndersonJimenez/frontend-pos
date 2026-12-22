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

  it('loads real KPIs, renders critical restock products with permission-gated actions, and reloads when switching period', () => {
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
      productosPorReponer: [
        {
          productoId: 2,
          sku: '7702',
          descripcion: 'Arroz Diana 500g',
          bodegaId: 1,
          bodegaNombre: 'Bodega Principal',
          stockActual: 0,
          stockMinimo: 10,
          sugeridoReponer: 25,
          unidadesVendidasPeriodo: 18,
          estado: 'AGOTADO',
        },
        {
          productoId: 3,
          sku: '7703',
          descripcion: 'Aceite Gourmet 1L',
          bodegaId: 1,
          bodegaNombre: 'Bodega Principal',
          stockActual: 3,
          stockMinimo: 8,
          sugeridoReponer: 5,
          unidadesVendidasPeriodo: 6,
          estado: 'BAJO',
        },
      ],
      ventasPorCategoria: [
        { categoriaId: 10, categoria: 'Lácteos y Huevos', unidades: 42, total: 360000, porcentaje: 58.1 },
        { categoriaId: 11, categoria: 'Abarrotes', unidades: 30, total: 260000, porcentaje: 41.9 },
      ],
      rentabilidadPeriodo: {
        ventasTotales: 620000,
        ventasNetas: 540000,
        costoEstimadoVentas: 378000,
        utilidadBrutaEstimada: 162000,
        margenBrutoPorcentaje: 30,
        coberturaCostoPorcentaje: 94.5,
        comprasTotal: 410000,
        comprasCantidad: 5,
        balanceComercial: 210000,
        gastosPeriodo: 62000,
        gastosCantidad: 3,
        utilidadNetaOperativaEstimada: 100000,
      },
    });
    fixture.detectChanges();

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Leche Entera');
    expect(html).toContain('Productos por reponer');
    expect(html).toContain('Arroz Diana 500g');
    expect(html).toContain('Agotado');
    expect(html).toContain('+25');
    expect(html).toContain('Aceite Gourmet 1L');
    expect(html).toContain('Bajo');
    expect(html).toContain('Compras →');
    expect(html).toContain('Ventas por categoría');
    expect(html).toContain('Rentabilidad y Ventas vs Compras');
    expect(html).toContain('30.0% margen');
    expect(html).toContain('3 gasto(s)');
    expect(html).toContain('Utilidad neta op.');
    expect(html).toContain('5 factura(s)');
    expect(html).toContain('94.5%');
    // User does NOT have /inventario permission, so Inventario link must not appear
    expect(html).not.toContain('Accesos rápidos');
    expect(html).not.toContain('Referencias sin stock');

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
      productosPorReponer: [],
      ventasPorCategoria: [],
      rentabilidadPeriodo: {
        ventasTotales: 0,
        ventasNetas: 0,
        costoEstimadoVentas: 0,
        utilidadBrutaEstimada: 0,
        margenBrutoPorcentaje: 0,
        coberturaCostoPorcentaje: 0,
        comprasTotal: 0,
        comprasCantidad: 0,
        balanceComercial: 0,
        gastosPeriodo: 0,
        gastosCantidad: 0,
        utilidadNetaOperativaEstimada: 0,
      },
    });
    fixture.detectChanges();

    const emptyHtml = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(emptyHtml).toContain('Todos los productos activos se encuentran por encima de su stock mínimo.');
    expect(emptyHtml).toContain('Sin ventas por categoría en este periodo');
    expect(emptyHtml).toContain('Sin movimientos de venta ni compra');
  });
});
