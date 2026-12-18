import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { ResponseAuthDTO } from '../models/auth-response.model';
import { authInterceptor } from './auth-interceptor';
import { AuthSession } from './auth-session';
import { AuthTokenService } from './auth-token.service';

describe('AuthSession, AuthTokenService and authInterceptor', () => {
  let session: AuthSession;
  let tokenService: AuthTokenService;
  let http: HttpClient;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
      ],
    });
    session = TestBed.inject(AuthSession);
    tokenService = TestBed.inject(AuthTokenService);
    http = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    session.logout();
    httpTestingController.verify();
  });

  it('stores session and permissions without passwords and authorizes child routes', () => {
    session.start(responseAuth(), 'usuario@empresa.com');

    const stored = sessionStorage.getItem('supermarket-pos.session');
    expect(stored).toContain('access_token');
    expect(stored).toContain('/productos');
    expect(stored).not.toContain('password');
    expect(session.isAuthenticated).toBe(true);
    expect(session.hasModulePermission('/productos')).toBe(true);
    expect(session.hasModulePermission('/productos/marcas')).toBe(true);
    expect(session.hasModulePermission('/ventas')).toBe(false);
  });

  it('keeps an expired access token session alive when refresh_token exists and clears it only when absent', () => {
    session.start(responseAuth(-60, 'refresh-token'), 'usuario@empresa.com');
    expect(session.isAuthenticated).toBe(true);
    expect(tokenService.needsRefresh()).toBe(true);

    session.start(responseAuth(-60, null), 'usuario@empresa.com');
    expect(session.isAuthenticated).toBe(false);
    expect(sessionStorage.getItem('supermarket-pos.session')).toBeNull();
  });

  it('adds the bearer token only to requests for the configured POS API', () => {
    session.start(responseAuth(3600), 'usuario@empresa.com');

    http.get(`${environment.apiUrl}/v1/productos`).subscribe();
    const apiRequest = httpTestingController.expectOne(`${environment.apiUrl}/v1/productos`);
    expect(apiRequest.request.headers.get('Authorization')).toBe(`Bearer ${session.accessToken}`);
    apiRequest.flush({});

    http.post(`${environment.authApiUrl}/api/generateToken/subscription`, '').subscribe();
    const authRequest = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription`,
    );
    expect(authRequest.request.headers.has('Authorization')).toBe(false);
    authRequest.flush({});
  });

  it('proactively refreshes an expiring token before calling the POS API without logging out', () => {
    session.start(responseAuth(10, 'refresh-old'), 'usuario@empresa.com');
    let result: unknown;

    http.get(`${environment.apiUrl}/v1/productos`).subscribe((value) => (result = value));

    const refreshReq = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription/refresh`,
    );
    expect(refreshReq.request.method).toBe('POST');
    expect(refreshReq.request.body).toEqual({ refresh_token: 'refresh-old' });
    const renewed = responseAuth(3600, 'refresh-new');
    refreshReq.flush(renewed);

    const posReq = httpTestingController.expectOne(`${environment.apiUrl}/v1/productos`);
    expect(posReq.request.headers.get('Authorization')).toBe(`Bearer ${renewed.access_token}`);
    posReq.flush({ ok: true });

    expect(result).toEqual({ ok: true });
    expect(session.isAuthenticated).toBe(true);
    expect(session.session()?.refresh_token).toBe('refresh-new');
  });

  it('shares a single refresh across concurrent 401 responses and retries transparently', () => {
    session.start(responseAuth(3600, 'refresh-1'), 'usuario@empresa.com');
    let clientsOk = false;
    let quoteOk = false;

    http.get(`${environment.apiUrl}/v1/clientes`).subscribe(() => (clientsOk = true));
    http.post(`${environment.apiUrl}/v1/ventas/cotizar`, {}).subscribe(() => (quoteOk = true));

    const firstClients = httpTestingController.expectOne(`${environment.apiUrl}/v1/clientes`);
    const firstQuote = httpTestingController.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`);
    firstClients.flush({}, { status: 401, statusText: 'Unauthorized' });
    firstQuote.flush({}, { status: 401, statusText: 'Unauthorized' });

    // Only ONE refresh request should be fired for both concurrent 401s
    const refreshReq = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription/refresh`,
    );
    const renewed = responseAuth(3600, 'refresh-2');
    refreshReq.flush(renewed);

    const retryClients = httpTestingController.expectOne(`${environment.apiUrl}/v1/clientes`);
    const retryQuote = httpTestingController.expectOne(`${environment.apiUrl}/v1/ventas/cotizar`);
    expect(retryClients.request.headers.get('Authorization')).toBe(`Bearer ${renewed.access_token}`);
    expect(retryQuote.request.headers.get('Authorization')).toBe(`Bearer ${renewed.access_token}`);
    retryClients.flush({ content: [] });
    retryQuote.flush({ total: 17850 });

    expect(clientsOk).toBe(true);
    expect(quoteOk).toBe(true);
    expect(session.isAuthenticated).toBe(true);
  });

  it('never clears the active cashier session when refresh fails', () => {
    session.start(responseAuth(3600, 'refresh-1'), 'usuario@empresa.com');
    let receivedStatus = 0;

    http.get(`${environment.apiUrl}/v1/productos`).subscribe({
      error: (err) => (receivedStatus = err.status),
    });

    const firstReq = httpTestingController.expectOne(`${environment.apiUrl}/v1/productos`);
    firstReq.flush({}, { status: 401, statusText: 'Unauthorized' });

    const refreshReq = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription/refresh`,
    );
    refreshReq.flush({ error: 'invalid_grant' }, { status: 400, statusText: 'Bad Request' });

    expect(receivedStatus).toBe(401);
    expect(session.isAuthenticated).toBe(true);
    expect(tokenService.reauthRequired()).toBe(true);
  });

  it('does not trigger a duplicate refresh on the same request when proactive refresh fails', () => {
    session.start(responseAuth(-30, 'refresh-expired'), 'usuario@empresa.com');
    let receivedStatus = 0;

    http.get(`${environment.apiUrl}/v1/productos`).subscribe({
      error: (err) => (receivedStatus = err.status),
    });

    const refreshReq = httpTestingController.expectOne(
      `${environment.authApiUrl}/api/generateToken/subscription/refresh`,
    );
    refreshReq.flush({ status: 401, message: 'Refresh token vencido' }, { status: 401, statusText: 'Unauthorized' });

    const posReq = httpTestingController.expectOne(`${environment.apiUrl}/v1/productos`);
    posReq.flush({}, { status: 401, statusText: 'Unauthorized' });

    // No second refresh request should be emitted for this same HTTP call.
    httpTestingController.expectNone(`${environment.authApiUrl}/api/generateToken/subscription/refresh`);
    expect(receivedStatus).toBe(401);
    expect(session.isAuthenticated).toBe(true);
    expect(tokenService.reauthRequired()).toBe(true);
  });
});

function responseAuth(
  expirationOffsetSeconds = 3600,
  refreshToken: string | null = 'refresh-token',
): ResponseAuthDTO {
  const exp = Math.floor(Date.now() / 1000) + expirationOffsetSeconds;
  const payload = btoa(JSON.stringify({ exp }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return {
    access_token: `header.${payload}.${refreshToken ?? 'none'}`,
    refresh_token: refreshToken ?? undefined,
    getModeDTO: null,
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
            idSubModulo: 10,
            submoduloName: 'Listado',
            commercialDescription: 'Listado de productos',
            title: 'Productos',
            path: '/productos',
            icon: 'list',
            activo: true,
          },
        ],
      },
    ],
    expired: false,
  };
}
