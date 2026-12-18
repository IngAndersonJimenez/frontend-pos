import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession } from '../../core/services/auth-session';
import { DevolucionesPage } from './devoluciones-page';

describe('DevolucionesPage', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    window.sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DevolucionesPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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

  it('loads sale and purchase returns and creates + processes a sale return with cash outflow', () => {
    const fixture = TestBed.createComponent(DevolucionesPage);
    fixture.detectChanges();

    httpMock.expectOne((req) => req.url.endsWith('/v1/cajas/sesiones/abierta')).flush({
      id: 7,
      cajaId: 1,
      usuarioAperturaId: 1,
      usuarioCierreId: null,
      fechaApertura: '2026-12-17T08:00:00',
      fechaCierre: null,
      saldoInicial: 50000,
      efectivoEsperado: 50000,
      efectivoContado: null,
      diferencia: null,
      estado: 'ABIERTA',
      requiereCierreAnterior: false,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/devoluciones-venta')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/devoluciones-compra')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });

    const cmp = fixture.componentInstance as unknown as {
      openCreateSale: (id?: number) => void;
      saleMotivo: string;
      saleLines: { cantidadDevolver: number; estadoProducto: string; reintegrarInventario: boolean }[];
      submitSaleReturn: () => void;
    };

    cmp.openCreateSale(100);
    httpMock.expectOne((req) => req.url.endsWith('/v1/ventas') && req.params.get('estado') === 'PAGADA').flush({
      content: [
        {
          id: 100,
          consecutivo: 'POS-100',
          tipoDocumento: 'POS',
          estado: 'PAGADA',
          fechaVenta: '2026-12-17T10:00:00',
          sucursalId: 1,
          bodegaId: 1,
          clienteId: null,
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
      size: 50,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/ventas/100')).flush({
      id: 100,
      consecutivo: 'POS-100',
      estado: 'PAGADA',
      fechaVenta: '2026-12-17T10:00:00',
      subtotal: 10000,
      descuento: 0,
      impuesto: 0,
      total: 10000,
      lineas: [
        {
          id: 201,
          productoId: 1,
          sku: 'SKU-1',
          descripcion: 'Leche Entera',
          cantidad: 2,
          cantidadBase: 2,
          precioUnitario: 5000,
          descuento: 0,
          impuesto: 0,
          total: 10000,
        },
      ],
    });

    cmp.saleMotivo = 'Cambio de cliente';
    cmp.saleLines[0].cantidadDevolver = 1;
    cmp.submitSaleReturn();

    const createReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/devoluciones-venta'),
    );
    expect(createReq.request.body.facturaVentaId).toBe(100);
    expect(createReq.request.body.lineas[0].reintegrarInventario).toBe(true);
    createReq.flush({
      id: 55,
      facturaVentaId: 100,
      consecutivoFactura: 'POS-100',
      fecha: '2026-12-17T21:50:00',
      motivo: 'Cambio de cliente',
      valorTotal: 5000,
      estado: 'BORRADOR',
      usuarioId: 1,
      lineas: [],
    });

    const procReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/devoluciones-venta/55/procesar'),
    );
    expect(procReq.request.body).toEqual({ cajaSesionId: 7, reintegrarEfectivoCaja: true });
    procReq.flush({
      id: 55,
      facturaVentaId: 100,
      consecutivoFactura: 'POS-100',
      fecha: '2026-12-17T21:50:00',
      motivo: 'Cambio de cliente',
      valorTotal: 5000,
      estado: 'PROCESADA',
      usuarioId: 1,
      lineas: [],
    });

    httpMock.expectOne((req) => req.url.endsWith('/v1/devoluciones-venta')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });
  });
});
