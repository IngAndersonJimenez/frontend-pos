import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MedioPagoList } from './medio-pago-list';

describe('MedioPagoList', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MedioPagoList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads payment methods including inactive ones and toggles status via PATCH', () => {
    const fixture = TestBed.createComponent(MedioPagoList);
    fixture.detectChanges();

    const listReq = httpMock.expectOne(
      (req) =>
        req.url.endsWith('/v1/medios-pago') &&
        req.params.get('incluirInactivos') === 'true' &&
        req.params.get('page') === '0' &&
        req.params.get('size') === '10',
    );
    listReq.flush({
      content: [
        { id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true },
        { id: 5, codigo: 'QR', descripcion: 'Pago QR', requiereReferencia: true, activo: false },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 10,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('EFECTIVO');
    expect(text).toContain('Sí (obligatoria)');

    const cmp = fixture.componentInstance as unknown as {
      onAction: (e: { action: string; row: object }) => void;
      confirmChangeStatus: () => void;
    };
    cmp.onAction({
      action: 'status',
      row: { id: 5, codigo: 'QR', descripcion: 'Pago QR', requiereReferencia: true, activo: false },
    });
    cmp.confirmChangeStatus();

    const patchReq = httpMock.expectOne(
      (req) =>
        req.method === 'PATCH' &&
        req.url.endsWith('/v1/medios-pago/5/activo') &&
        req.params.get('activo') === 'true',
    );
    patchReq.flush({ id: 5, codigo: 'QR', descripcion: 'Pago QR', requiereReferencia: true, activo: true });

    const reloadReq = httpMock.expectOne((req) => req.url.endsWith('/v1/medios-pago'));
    reloadReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  });
});
