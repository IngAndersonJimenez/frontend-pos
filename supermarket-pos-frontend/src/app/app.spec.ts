import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { ResponseAuthDTO } from './core/models/auth-response.model';
import { authInterceptor } from './core/services/auth-interceptor';
import { AuthSession } from './core/services/auth-session';
import { environment } from '../environments/environment';

describe('App shell', () => {
  let router: Router;
  let httpTestingController: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      httpTestingController.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('renders the dashboard inside the main layout', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(AuthSession).start(authResponse(), 'usuario@empresa.com');
    await router.navigateByUrl('/dashboard');
    await fixture.whenStable();
    fixture.detectChanges();
    flushDashboardSummary(httpTestingController);
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-main-layout')).toBeTruthy();
    expect(element.querySelector('app-dashboard')).toBeTruthy();
    expect(element.querySelector('app-sidebar')).toBeTruthy();
    expect(element.querySelector('app-header')).toBeTruthy();
  });

  it('navigates to products module and updates the breadcrumb', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(AuthSession).start(authResponse(), 'usuario@empresa.com');
    await router.navigateByUrl('/productos');
    await fixture.whenStable();
    fixture.detectChanges();

    const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 };
    for (const endpoint of ['/v1/marcas', '/v1/categorias', '/v1/medidas', '/v1/impuestos', '/v1/agrupaciones', '/v1/productos']) {
      const req = httpTestingController.expectOne((candidate) => candidate.url === `${environment.apiUrl}${endpoint}`);
      expect(req.request.method).toBe('GET');
      req.flush(emptyPage);
    }
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-producto-list')).toBeTruthy();
    expect(element.querySelector('app-breadcrumb')?.textContent).toContain('Productos');
    expect(element.querySelector('.sidebar__link--active')?.textContent).toContain('Productos');
  });

  it('navigates to each product catalog and requests its paginated REST collection', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(AuthSession).start(authResponse(), 'usuario@empresa.com');

    const catalogs = [
      { path: '/productos/marcas', endpoint: '/v1/marcas', selector: 'app-marcas-list' },
      { path: '/productos/categorias', endpoint: '/v1/categorias', selector: 'app-categorias-list' },
      { path: '/productos/medidas', endpoint: '/v1/medidas', selector: 'app-medidas-list' },
      { path: '/productos/impuestos', endpoint: '/v1/impuestos', selector: 'app-impuestos-list' },
    ];

    for (const catalog of catalogs) {
      await router.navigateByUrl(catalog.path);
      await fixture.whenStable();
      fixture.detectChanges();

      const requests = httpTestingController.match(
        (candidate) => candidate.url === `${environment.apiUrl}${catalog.endpoint}`,
      );
      expect(requests.length).toBeGreaterThanOrEqual(1);
      const paginatedRequest = requests.find(
        (candidate) => candidate.request.params.get('page') === '0' && candidate.request.params.get('size') === '10',
      );
      expect(paginatedRequest).toBeTruthy();
      expect(paginatedRequest!.request.method).toBe('GET');
      for (const req of requests) {
        req.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: Number(req.request.params.get('size') ?? 10) });
      }
      await fixture.whenStable();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector(catalog.selector)).toBeTruthy();
    }
  });

  it('creates the authenticated company using idUser when no company record exists', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(AuthSession).start(authResponse(), 'usuario@empresa.com');

    await router.navigateByUrl('/empresa');
    await fixture.whenStable();
    const lookup = httpTestingController.expectOne(
      (request) => request.url === `${environment.apiUrl}/v1/empresas/actual` && request.params.get('idUser') === '42',
    );
    expect(lookup.request.method).toBe('GET');
    lookup.flush({ message: 'No existe empresa' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-empresa-form')).toBeTruthy();
    const controls = [
      { name: 'tipoDocumento', value: '1' },
      { name: 'numeroDocumento', value: '900123456' },
      { name: 'razonSocial', value: 'Comercial de Prueba S.A.S.' },
    ];
    for (const control of controls) {
      const input = element.querySelector<HTMLInputElement | HTMLSelectElement>(`[formcontrolname="${control.name}"]`)!;
      input.value = control.value;
      input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    }
    fixture.detectChanges();

    const submit = element.querySelector<HTMLButtonElement>('app-empresa-form app-form-actions button.button--primary')!;
    submit.click();
    fixture.detectChanges();

    const request = httpTestingController.expectOne(`${environment.apiUrl}/v1/empresas/actual`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({
      idUser: 42,
      tipoDocumento: '1',
      numeroDocumento: '900123456',
      razonSocial: 'Comercial de Prueba S.A.S.',
    });
    request.flush(empresaResponse());
    const syncRequest = httpTestingController.expectOne(
      (candidate) =>
        candidate.url === `${environment.apiUrl}/v1/usuarios/actual/sincronizar` &&
        candidate.params.get('idEmpresa') === '42',
    );
    expect(syncRequest.request.method).toBe('POST');
    syncRequest.flush({});
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Datos de empresa creados');
  });

  it('opens the login screen at the application entry route', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/');
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(router.url).toBe('/login');
    expect(element.querySelector('app-login')).toBeTruthy();
    expect(element.querySelector('#email')).toBeTruthy();
    expect(element.querySelector('#password')).toBeTruthy();
  });

  it('redirects a direct dashboard visit to login until the prototype form is submitted', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/dashboard');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/login');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-login')).toBeTruthy();
  });

  it('authenticates through generateToken/subscription and navigates to the dashboard', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/login');
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const email = element.querySelector<HTMLInputElement>('#email');
    const password = element.querySelector<HTMLInputElement>('#password');
    expect(email).toBeTruthy();
    expect(password).toBeTruthy();

    email!.value = 'usuario@empresa.com';
    email!.dispatchEvent(new Event('input'));
    password!.value = 'clave-de-prueba';
    password!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = element.querySelector('form');
    form!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const request = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Content-Type')).toContain(
      'application/x-www-form-urlencoded',
    );
    const postedCredentials = new URLSearchParams(request.request.body as string);
    expect(postedCredentials.get('username')).toBe('usuario@empresa.com');
    expect(postedCredentials.get('password')).toBe('clave-de-prueba');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(authResponse());

    const syncRequest = await vi.waitFor(() =>
      httpTestingController.expectOne(
        (candidate) =>
          candidate.url === `${environment.apiUrl}/v1/usuarios/actual/sincronizar` &&
          candidate.params.get('idEmpresa') === '42',
      ),
    );
    expect(syncRequest.request.method).toBe('POST');
    syncRequest.flush({});

    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(AuthSession).isAuthenticated).toBe(true);
    expect(TestBed.inject(AuthSession).hasModulePermission('/dashboard')).toBe(true);
    await vi.waitFor(() => expect(router.url).toBe('/dashboard'));
    fixture.detectChanges();
    flushDashboardSummary(httpTestingController);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/dashboard');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-dashboard')).toBeTruthy();
    expect(sessionStorage.getItem('supermarket-pos.session')).toContain('access_token');
    expect(sessionStorage.getItem('supermarket-pos.session')).not.toContain('clave-de-prueba');
    expect(sessionStorage.getItem('supermarket-pos.session')).toContain('refresh_token');
  });

  it('shows a generic error and does not create a session when authentication fails', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/login');
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const email = element.querySelector<HTMLInputElement>('#email')!;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    email.value = 'usuario@empresa.com';
    email.dispatchEvent(new Event('input'));
    password.value = 'incorrecta';
    password.dispatchEvent(new Event('input'));
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    const request = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription`,
    );
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'No fue posible iniciar sesión',
      ),
    );

    expect(router.url).toBe('/login');
    expect(sessionStorage.getItem('supermarket-pos.session')).toBeNull();
    expect(password.value).toBe('');
  });
});

function authResponse(): ResponseAuthDTO {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = btoa(JSON.stringify({ exp }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return {
    access_token: `header.${payload}.signature`,
    refresh_token: 'refresh-token-not-persisted',
    getModeDTO: { id: 1, descripcion: 'Prueba' },
    idUser: 42,
    getModuleDTO: [
      {
        idModulo: 1,
        moduloName: 'Productos',
        commercialDescription: 'Productos',
        title: 'Productos',
        path: '/productos',
        icon: 'products',
        subModuleDTOList: [
          {
            idSubModulo: 11,
            submoduloName: 'Marcas',
            commercialDescription: 'Administración de marcas',
            title: 'Marcas',
            path: '/productos/marcas',
            icon: 'brands',
            activo: true,
          },
          {
            idSubModulo: 12,
            submoduloName: 'Categorías',
            commercialDescription: 'Administración de categorías',
            title: 'Categorías',
            path: '/productos/categorias',
            icon: 'categories',
            activo: true,
          },
          {
            idSubModulo: 13,
            submoduloName: 'Medidas',
            commercialDescription: 'Administración de medidas',
            title: 'Medidas',
            path: '/productos/medidas',
            icon: 'measures',
            activo: true,
          },
          {
            idSubModulo: 14,
            submoduloName: 'Impuestos',
            commercialDescription: 'Administración de impuestos',
            title: 'Impuestos',
            path: '/productos/impuestos',
            icon: 'taxes',
            activo: true,
          },
        ],
      },
    ],
    expired: false,
  };
}

function flushDashboardSummary(httpTestingController: HttpTestingController): void {
  const request = httpTestingController.expectOne(
    (candidate) =>
      candidate.url === `${environment.apiUrl}/v1/dashboard/resumen` &&
      candidate.params.get('dias') === '7',
  );
  expect(request.request.method).toBe('GET');
  request.flush({
    diasPeriodo: 7,
    generadoEn: '2026-12-28T12:00:00',
    ventasHoy: 0,
    transaccionesHoy: 0,
    ticketPromedioHoy: 0,
    ventasPeriodo: 0,
    transaccionesPeriodo: 0,
    cajasAbiertas: 0,
    productosSinStock: 0,
    lotesPorVencer30Dias: 0,
    cuentasPorPagarPendiente: 0,
    cuentasPorPagarVencido: 0,
    cuentasPorPagarVencidas: 0,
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
}

function empresaResponse() {
  return {
    id: 42,
    tipoDocumento: 'NIT',
    numeroDocumento: '900123456',
    razonSocial: 'Comercial de Prueba S.A.S.',
    nombreComercial: null,
    correo: null,
    telefono: null,
    direccion: null,
    activo: true,
    creadoEn: '2026-12-13T12:00:00',
    actualizadoEn: null,
  };
}
