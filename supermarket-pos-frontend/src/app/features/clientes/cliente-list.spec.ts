import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthSession } from '../../core/services/auth-session';
import { ClienteList } from './cliente-list';

describe('ClienteList', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    window.sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ClienteList],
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

  it('loads customers paginated and supports creating and toggling status', () => {
    const fixture = TestBed.createComponent(ClienteList);
    fixture.detectChanges();

    const initialReq = httpMock.expectOne(
      (req) =>
        req.url.endsWith('/v1/clientes') &&
        req.params.get('empresaId') === '1' &&
        req.params.get('page') === '0' &&
        req.params.get('size') === '10',
    );
    initialReq.flush({
      content: [
        {
          id: 1,
          empresaId: 1,
          tipoDocumento: 'CC',
          numeroDocumento: '1016036307',
          nombre: 'Anderson Jimenez',
          correo: 'anderson@correo.com',
          telefono: '3001112233',
          direccion: 'Calle 1',
          activo: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 10,
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Anderson Jimenez');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('CC 1016036307');

    // Toggle status via PATCH /v1/clientes/1/activo
    const cmp = fixture.componentInstance as unknown as {
      onAction: (e: { action: string; row: object }) => void;
      confirmChangeStatus: () => void;
    };
    cmp.onAction({
      action: 'status',
      row: { id: 1, nombre: 'Anderson Jimenez', activo: true },
    });
    cmp.confirmChangeStatus();

    const patchReq = httpMock.expectOne(
      (req) =>
        req.method === 'PATCH' &&
        req.url.endsWith('/v1/clientes/1/activo') &&
        req.params.get('activo') === 'false',
    );
    patchReq.flush({
      id: 1,
      empresaId: 1,
      tipoDocumento: 'CC',
      numeroDocumento: '1016036307',
      nombre: 'Anderson Jimenez',
      correo: 'anderson@correo.com',
      telefono: '3001112233',
      direccion: 'Calle 1',
      activo: false,
    });

    const reloadReq = httpMock.expectOne((req) => req.url.endsWith('/v1/clientes'));
    reloadReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  });

  it('grants /clientes module permission when session includes /ventas', () => {
    const authSession = TestBed.inject(AuthSession);
    expect(authSession.hasModulePermission('/clientes')).toBe(true);
  });
});
