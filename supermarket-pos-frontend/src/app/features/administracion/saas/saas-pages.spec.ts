import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from '../../../core/services/auth-interceptor';
import { AuthSession } from '../../../core/services/auth-session';
import { SuscripcionPage } from './suscripcion-page';
import { UsuariosRolesPage } from './usuarios-roles-page';

describe('SaaS Admin Pages (Usuarios/Roles & Suscripción)', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    window.sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [UsuariosRolesPage, SuscripcionPage],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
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
            idModulo: 24,
            moduloName: 'Administracion',
            commercialDescription: 'Admin',
            title: 'Administración',
            path: '/administracion',
            icon: 'boxes',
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

  it('creates a secondary user with role and modules attaching Bearer JWT to subscription service', () => {
    const fixture = TestBed.createComponent(UsuariosRolesPage);
    fixture.detectChanges();

    const rolesReq = httpMock.expectOne((req) => req.url.endsWith('/application-roles/all'));
    expect(rolesReq.request.headers.get('Authorization')).toBe('Bearer header.eyJleHAiOjk5OTk5OTk5OTl9.sig');
    rolesReq.flush({
      resultDTO: { resultCode: 1, resultMessage: 'OK' },
      resultGeneric: [{ idApplicationRole: 2, description: 'Cajero', active: true }],
    });

    httpMock.expectOne((req) => req.url.endsWith('/secondary-role-modules/admin/1')).flush({
      resultDTO: { resultCode: 1, resultMessage: 'OK' },
      resultGeneric: [],
    });

    httpMock.expectOne((req) => req.url.endsWith('/v1/usuarios')).flush([
      {
        id: 1,
        empresaId: 1,
        nombre: 'Admin Principal',
        correo: 'admin@pos.test',
        usuarioLogin: 'admin@pos.test',
        activo: true,
        creadoEn: '2026-12-01T10:00:00',
      },
    ]);

    const cmp = fixture.componentInstance as unknown as {
      openCreate: () => void;
      firstName: string;
      lastName: string;
      email: string;
      submitCreate: () => void;
    };
    cmp.openCreate();
    cmp.firstName = 'Laura';
    cmp.lastName = 'Gómez';
    cmp.email = 'laura@pos.test';
    cmp.submitCreate();

    const createReq = httpMock.expectOne(
      (req) =>
        req.method === 'POST' &&
        req.url.endsWith('/second-users/create-with-role') &&
        req.params.get('adminUserId') === '1' &&
        req.params.get('roleId') === '2',
    );
    createReq.flush({
      resultDTO: { resultCode: 1, resultMessage: 'Usuario secundario creado' },
      resultGeneric: { idSecondUser: 44, name: 'Laura', lastName: 'Gómez', email: 'laura@pos.test', active: true },
    });

    const roleReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/primary-secondary-roles/create'),
    );
    roleReq.flush({
      resultDTO: { resultCode: 1, resultMessage: 'OK' },
      resultGeneric: { idPrimarySecondaryRole: 71, active: true },
    });

    const modReq = httpMock.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/secondary-role-modules/assign-modules'),
    );
    expect(modReq.request.body).toEqual({ idPrimarySecondaryRole: 71, moduleIds: [3], active: true });
    modReq.flush({
      resultDTO: { resultCode: 1, resultMessage: 'Módulos asignados: 1 de 1' },
      resultGeneric: [],
    });

    httpMock.expectOne((req) => req.url.endsWith('/secondary-role-modules/admin/1')).flush({
      resultDTO: { resultCode: 1, resultMessage: 'OK' },
      resultGeneric: [],
    });
  });

  it('loads subscription details and verifies expiration against subscription service', () => {
    const fixture = TestBed.createComponent(SuscripcionPage);
    fixture.detectChanges();

    const subReq = httpMock.expectOne((req) => req.url.endsWith('/payment-plan-users/info/user/1'));
    expect(subReq.request.headers.get('Authorization')).toBe('Bearer header.eyJleHAiOjk5OTk5OTk5OTl9.sig');
    subReq.flush({
      resultDTO: { resultCode: 1, resultMessage: 'OK' },
      resultGeneric: {
        paymentPlanUserInfoList: [
          {
            idPagoPlanUser: 9,
            idUser: 1,
            userEmail: 'admin@pos.test',
            socialReason: 'Supermercado Central',
            idPlan: 2,
            planName: 'Plan Profesional',
            planDescription: 'Multicaja e inventario',
            planPrice: 149000,
            planPeriodDescription: 'Mensual',
            planMonths: 1,
            idPayment: 12,
            paymentStatus: 'approved',
            paymentAmount: 149000,
            startDate: '2026-12-01T00:00:00Z',
            endDate: '2027-01-01T00:00:00Z',
            active: true,
          },
        ],
      },
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Plan Profesional');
    expect(text).toContain('Supermercado Central');

    const cmp = fixture.componentInstance as unknown as { verifyExpiration: () => void };
    cmp.verifyExpiration();

    httpMock.expectOne((req) => req.url.endsWith('/payment-plan-users/check-expiration/idPagoPlanUser/9')).flush({
      resultDTO: { resultCode: 1, resultMessage: 'Suscripción vigente' },
      resultGeneric: false,
    });
    httpMock.expectOne((req) => req.url.endsWith('/payment-plan-users/info/user/1')).flush({
      resultDTO: { resultCode: 1, resultMessage: 'OK' },
      resultGeneric: { paymentPlanUserInfoList: [] },
    });
  });
});
