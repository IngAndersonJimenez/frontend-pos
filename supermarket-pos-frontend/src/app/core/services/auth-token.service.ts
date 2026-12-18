import { HttpBackend, HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginSession, ResponseAuthDTO } from '../models/auth-response.model';
import { AuthSession } from './auth-session';

const REFRESH_LEAD_TIME_MS = 60_000;
const BASE_RETRY_MS = 5_000;
const MAX_RETRY_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class AuthTokenService {
  private readonly http: HttpClient;
  private readonly session = inject(AuthSession);
  private refreshInFlight: Observable<LoginSession> | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private consecutiveFailures = 0;

  private readonly reauthRequiredState = signal(false);
  readonly reauthRequired = this.reauthRequiredState.asReadonly();

  constructor(backend: HttpBackend) {
    // Refresh requests bypass the POS interceptor to avoid refresh loops.
    this.http = new HttpClient(backend);
    effect(() => this.scheduleRefresh(this.session.session()));
    this.registerWakeListeners();
  }

  needsRefresh(current: LoginSession | null = this.session.session()): boolean {
    if (!current?.refresh_token || current.tokenExpiresAt === null) {
      return false;
    }
    return current.tokenExpiresAt - Date.now() <= REFRESH_LEAD_TIME_MS;
  }

  refreshAccessToken(): Observable<LoginSession> {
    if (this.refreshInFlight) return this.refreshInFlight;

    const refreshToken = this.session.session()?.refresh_token;
    if (!refreshToken) {
      return throwError(() => new Error('La sesión no tiene un refresh token disponible.'));
    }

    const request = this.http
      .post<ResponseAuthDTO>(
        `${environment.authApiUrl}/api/generateToken/subscription/refresh`,
        { refresh_token: refreshToken },
        { headers: new HttpHeaders({ 'Content-Type': 'application/json' }) },
      )
      .pipe(
        tap((response) => {
          this.consecutiveFailures = 0;
          this.reauthRequiredState.set(false);
          this.session.updateTokens(response);
        }),
        map(() => this.session.session()!),
        catchError((error: unknown) => {
          this.consecutiveFailures += 1;
          if (this.isPermanentRefreshRejection(error)) {
            this.reauthRequiredState.set(true);
          }
          return throwError(() => error);
        }),
        finalize(() => {
          this.refreshInFlight = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    this.refreshInFlight = request;
    return request;
  }

  ensureFreshAccessToken(): Observable<LoginSession> {
    const current = this.session.session();
    if (!current) return throwError(() => new Error('No hay una sesión autenticada.'));
    if (!this.needsRefresh(current)) {
      return of(current);
    }
    return this.refreshAccessToken();
  }

  checkAndRefreshIfNeeded(): void {
    const current = this.session.session();
    if (!current?.refresh_token || this.refreshInFlight || this.reauthRequiredState()) {
      return;
    }
    if (this.needsRefresh(current)) {
      this.refreshAccessToken().subscribe({
        error: (err: unknown) => this.handleBackgroundRefreshError(err),
      });
    } else {
      this.scheduleRefresh(current);
    }
  }

  private scheduleRefresh(current: LoginSession | null): void {
    this.clearTimer();
    if (!current) {
      this.consecutiveFailures = 0;
      this.reauthRequiredState.set(false);
      return;
    }
    if (!current.refresh_token || current.tokenExpiresAt === null) return;

    const remainingMs = current.tokenExpiresAt - Date.now();
    const leadMs = Math.min(REFRESH_LEAD_TIME_MS, Math.max(5_000, Math.floor(remainingMs * 0.25)));
    const delay = Math.max(0, remainingMs - leadMs);

    this.refreshTimer = setTimeout(() => {
      this.refreshAccessToken().subscribe({
        error: (err: unknown) => this.handleBackgroundRefreshError(err),
      });
    }, delay);
  }

  private handleBackgroundRefreshError(error: unknown): void {
    // Nunca cerrar sesión ni borrar el carrito en caso de fallo de renovación.
    if (!this.session.session()?.refresh_token || this.isPermanentRefreshRejection(error)) {
      return;
    }
    const backoff = Math.min(
      MAX_RETRY_MS,
      BASE_RETRY_MS * Math.pow(2, Math.max(0, this.consecutiveFailures - 1)),
    );
    this.clearTimer();
    this.refreshTimer = setTimeout(() => {
      this.refreshAccessToken().subscribe({
        error: (err: unknown) => this.handleBackgroundRefreshError(err),
      });
    }, backoff);
  }

  private isPermanentRefreshRejection(error: unknown): boolean {
    return error instanceof HttpErrorResponse && (error.status === 400 || error.status === 401);
  }

  private clearTimer(): void {
    if (this.refreshTimer !== null) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private registerWakeListeners(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkAndRefreshIfNeeded();
      }
    });
    window.addEventListener('focus', () => this.checkAndRefreshIfNeeded());
    window.addEventListener('online', () => {
      this.reauthRequiredState.set(false);
      this.checkAndRefreshIfNeeded();
    });
  }
}
