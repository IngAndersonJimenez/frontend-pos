import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PromocionPage } from './promocion-page';

describe('PromocionPage', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PromocionPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists promotions, creates and immediately activates a campaign, and finalizes via confirm dialog', () => {
    const fixture = TestBed.createComponent(PromocionPage);
    fixture.detectChanges();

    const existingPromo = {
      id: 10,
      empresaId: 1,
      nombre: 'Madrugón Lácteos',
      descripcion: '15% en leche entera',
      tipo: 'PORCENTAJE',
      valor: 15,
      fechaInicio: '2026-12-01T00:00:00',
      fechaFin: '2026-12-31T23:59:59',
      estado: 'ACTIVA',
      vigente: true,
      productoIds: [1],
      productos: [{ id: 1, sku: '7702177022245', descripcion: 'LECHE ENTERA ALQUERIA' }],
    };

    const listReq = httpMock.expectOne(
      (req) => req.url.endsWith('/v1/promociones') && req.params.get('page') === '0' && req.params.get('size') === '15',
    );
    listReq.flush({
      content: [existingPromo],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Madrugón Lácteos');
    expect(text).toContain('15% de descuento');

    const cmp = fixture.componentInstance as unknown as {
      openCreate: () => void;
      nombre: string;
      tipo: string;
      valor: number;
      fechaInicio: string;
      fechaFin: string;
      activateNow: boolean;
      addProductFromPicker: (p: { id: number; sku: string; descripcion: string }) => void;
      submitForm: () => void;
      actionTarget: { set: (v: { action: 'finalizar' | 'cancelar'; promo: typeof existingPromo } | null) => void };
      confirmAction: () => void;
    };

    cmp.openCreate();
    cmp.nombre = '2x1 Bebidas';
    cmp.tipo = 'CANTIDAD_X_PRECIO';
    cmp.valor = 2;
    cmp.fechaInicio = '2026-12-18T08:00';
    cmp.fechaFin = '2026-12-25T23:59';
    cmp.activateNow = true;
    cmp.addProductFromPicker({ id: 5, sku: 'BEB-001', descripcion: 'GASEOSA 1.5L' });
    cmp.submitForm();

    const createReq = httpMock.expectOne((req) => req.method === 'POST' && req.url.endsWith('/v1/promociones'));
    expect(createReq.request.body.productoIds).toEqual([5]);
    expect(createReq.request.body.tipo).toBe('CANTIDAD_X_PRECIO');
    createReq.flush({
      id: 11,
      empresaId: 1,
      nombre: '2x1 Bebidas',
      descripcion: null,
      tipo: 'CANTIDAD_X_PRECIO',
      valor: 2,
      fechaInicio: '2026-12-18T08:00:00',
      fechaFin: '2026-12-25T23:59:00',
      estado: 'BORRADOR',
      vigente: false,
      productoIds: [5],
      productos: [{ id: 5, sku: 'BEB-001', descripcion: 'GASEOSA 1.5L' }],
    });

    const activateReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/promociones/11/activar'),
    );
    activateReq.flush({
      id: 11,
      empresaId: 1,
      nombre: '2x1 Bebidas',
      descripcion: null,
      tipo: 'CANTIDAD_X_PRECIO',
      valor: 2,
      fechaInicio: '2026-12-18T08:00:00',
      fechaFin: '2026-12-25T23:59:00',
      estado: 'ACTIVA',
      vigente: true,
      productoIds: [5],
      productos: [{ id: 5, sku: 'BEB-001', descripcion: 'GASEOSA 1.5L' }],
    });

    httpMock.expectOne((req) => req.method === 'GET' && req.url.endsWith('/v1/promociones')).flush({
      content: [existingPromo],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });

    cmp.actionTarget.set({ action: 'finalizar', promo: existingPromo });
    cmp.confirmAction();

    const finalizeReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/v1/promociones/10/finalizar'),
    );
    finalizeReq.flush({ ...existingPromo, estado: 'FINALIZADA', vigente: false });

    httpMock.expectOne((req) => req.method === 'GET' && req.url.endsWith('/v1/promociones')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });
  });
});
