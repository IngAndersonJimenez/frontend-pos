import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NumeracionList } from './numeracion-list';

describe('NumeracionList', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NumeracionList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads numbering resolutions and toggles active status via PATCH', () => {
    const fixture = TestBed.createComponent(NumeracionList);
    fixture.detectChanges();

    const listReq = httpMock.expectOne(
      (req) =>
        req.url.endsWith('/v1/numeraciones') &&
        req.params.get('page') === '0' &&
        req.params.get('size') === '10',
    );
    const row = {
      id: 2,
      sucursalId: 1,
      sucursalCodigo: 'SUC001',
      sucursalNombre: 'Principal',
      tipoDocumento: 'FACTURA_ELECTRONICA',
      prefijo: 'FE',
      numeroInicial: 1,
      numeroFinal: 5000,
      consecutivoActual: 15,
      proximoConsecutivo: 16,
      disponibles: 4985,
      resolucion: '18764000001234',
      fechaInicioVigencia: '2026-01-01',
      fechaFinVigencia: '2027-01-01',
      vigente: true,
      activo: true,
    };
    listReq.flush({
      content: [row],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('FACTURA_ELECTRONICA');
    expect(text).toContain('FE16');

    const cmp = fixture.componentInstance as unknown as {
      onAction: (e: { action: string; row: object }) => void;
      confirmChangeStatus: () => void;
    };
    cmp.onAction({ action: 'status', row });
    cmp.confirmChangeStatus();

    const patchReq = httpMock.expectOne(
      (req) =>
        req.method === 'PATCH' &&
        req.url.endsWith('/v1/numeraciones/2/activo') &&
        req.params.get('activo') === 'false',
    );
    patchReq.flush({ ...row, activo: false, vigente: false });

    httpMock.expectOne((req) => req.url.endsWith('/v1/numeraciones')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 10,
    });
  });
});
