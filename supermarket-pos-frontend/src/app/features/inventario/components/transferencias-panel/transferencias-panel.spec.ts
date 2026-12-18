import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthSession } from '../../../../core/services/auth-session';
import { TransferenciasPanel } from './transferencias-panel';

describe('TransferenciasPanel', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    window.sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TransferenciasPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const authSession = TestBed.inject(AuthSession);
    authSession.start(
      {
        access_token: 'header.eyJleHAiOjk5OTk5OTk5OTl9.sig',
        refresh_token: 'refresh-token',
        getModeDTO: null,
        idUser: 1,
        expired: false,
        getModuleDTO: [],
      },
      'admin@pos.test',
    );

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    window.sessionStorage.clear();
  });

  it('loads transfers, creates + dispatches a transfer, and receives it emitting stockChanged', () => {
    const fixture = TestBed.createComponent(TransferenciasPanel);
    let stockChangedCount = 0;
    fixture.componentInstance.stockChanged.subscribe(() => stockChangedCount++);
    fixture.detectChanges();

    httpMock.expectOne((req) => req.url.endsWith('/v1/transferencias-inventario')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/sucursales')).flush({
      content: [{ id: 1, codigo: 'SUC1', nombre: 'Principal', activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    httpMock.expectOne((req) => req.url.endsWith('/v1/bodegas')).flush([
      { id: 1, sucursalId: 1, codigo: 'BD1', nombre: 'Principal', tipo: 'VENTA', activo: true },
      { id: 2, sucursalId: 1, codigo: 'BD2', nombre: 'Bodega 2', tipo: 'ALMACEN', activo: true },
    ]);

    const cmp = fixture.componentInstance as unknown as {
      openCreate: () => void;
      lines: { productoId: number | null; cantidadSolicitada: number }[];
      submitCreate: () => void;
      receiveTransfer: (t: { id: number }) => void;
    };

    cmp.openCreate();
    cmp.lines[0].productoId = 10;
    cmp.lines[0].cantidadSolicitada = 5;
    cmp.submitCreate();

    const createReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/transferencias-inventario'),
    );
    expect(createReq.request.body).toEqual({
      bodegaOrigenId: 1,
      bodegaDestinoId: 2,
      observacion: null,
      lineas: [{ productoId: 10, cantidadSolicitada: 5 }],
    });
    const draft = {
      id: 99,
      bodegaOrigenId: 1,
      bodegaOrigenCodigo: 'BD1',
      bodegaOrigenNombre: 'Principal',
      bodegaDestinoId: 2,
      bodegaDestinoCodigo: 'BD2',
      bodegaDestinoNombre: 'Bodega 2',
      fechaSolicitud: '2026-12-17T22:15:00',
      fechaConfirmacion: null,
      estado: 'BORRADOR',
      usuarioId: 1,
      observacion: null,
      lineas: [],
    };
    createReq.flush(draft);

    const dispatchReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/transferencias-inventario/99/despachar'),
    );
    const inTransit = { ...draft, estado: 'EN_TRANSITO' };
    dispatchReq.flush(inTransit);

    httpMock.expectOne((req) => req.url.endsWith('/v1/transferencias-inventario')).flush({
      content: [inTransit],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });
    expect(stockChangedCount).toBe(1);

    // Receive transfer
    cmp.receiveTransfer(inTransit);
    httpMock
      .expectOne((req) => req.method === 'POST' && req.url.endsWith('/v1/transferencias-inventario/99/recibir'))
      .flush({ ...inTransit, estado: 'RECIBIDA' });
    httpMock.expectOne((req) => req.url.endsWith('/v1/transferencias-inventario')).flush({
      content: [{ ...inTransit, estado: 'RECIBIDA' }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });
    expect(stockChangedCount).toBe(2);
  });
});
