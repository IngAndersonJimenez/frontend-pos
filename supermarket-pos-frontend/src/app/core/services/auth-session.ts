import { Injectable, signal } from '@angular/core';
import {
  GetModuleAndSubModuleDTO,
  LoginSession,
  ResponseAuthDTO,
} from '../models/auth-response.model';

const SESSION_STORAGE_KEY = 'supermarket-pos.session';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly state = signal<LoginSession | null>(this.restore());
  readonly session = this.state.asReadonly();

  get accessToken(): string | null {
    const session = this.activeSession();
    return session?.access_token ?? null;
  }

  get isAuthenticated(): boolean {
    return this.activeSession() !== null;
  }

  start(response: ResponseAuthDTO, email: string): void {
    if (!response.access_token) {
      throw new Error('La respuesta de autenticación no contiene access token.');
    }

    const session: LoginSession = {
      access_token: response.access_token,
      refresh_token: response.refresh_token ?? null,
      email,
      idUser: response.idUser ?? null,
      getModeDTO: response.getModeDTO ?? null,
      getModuleDTO: response.getModuleDTO ?? [],
      expired: response.expired,
      tokenExpiresAt: this.readTokenExpiration(response.access_token),
    };

    this.state.set(session);
    this.persist(session);
  }

  updateTokens(response: ResponseAuthDTO): LoginSession {
    const current = this.state();
    if (!current || !response.access_token) {
      throw new Error('No fue posible actualizar los tokens de autenticación.');
    }

    const updated: LoginSession = {
      ...current,
      access_token: response.access_token,
      refresh_token: response.refresh_token ?? current.refresh_token,
      idUser: response.idUser ?? current.idUser,
      getModeDTO: response.getModeDTO ?? current.getModeDTO,
      getModuleDTO: response.getModuleDTO ?? current.getModuleDTO,
      expired: response.expired ?? current.expired,
      tokenExpiresAt: this.readTokenExpiration(response.access_token),
    };
    this.state.set(updated);
    this.persist(updated);
    return updated;
  }

  logout(): void {
    this.state.set(null);
    this.removeStoredSession();
  }

  hasModulePermission(routePath: string): boolean {
    const session = this.activeSession();
    const requestedPath = this.normalizePath(routePath);

    if (!session) {
      return false;
    }

    if (requestedPath === '/dashboard' || requestedPath === '/empresa') {
      return true;
    }

    if (
      session.getModuleDTO.some((module) =>
        this.moduleAllowsPath(module, requestedPath),
      )
    ) {
      return true;
    }

    if (requestedPath === '/clientes' || requestedPath.startsWith('/clientes/')) {
      return session.getModuleDTO.some(
        (module) =>
          this.moduleAllowsPath(module, '/ventas') ||
          this.moduleAllowsPath(module, '/administracion'),
      );
    }

    if (requestedPath === '/gastos' || requestedPath.startsWith('/gastos/')) {
      return session.getModuleDTO.some(
        (module) =>
          this.moduleAllowsPath(module, '/compras') ||
          this.moduleAllowsPath(module, '/administracion'),
      );
    }

    return false;
  }

  private moduleAllowsPath(
    module: GetModuleAndSubModuleDTO,
    requestedPath: string,
  ): boolean {
    if (this.pathAllows(module.path, requestedPath)) {
      return true;
    }

    return (module.subModuleDTOList ?? []).some(
      (subModule) =>
        subModule.activo &&
        this.pathAllows(subModule.path, requestedPath),
    );
  }

  private pathAllows(allowedPath: string | null | undefined, requestedPath: string): boolean {
    const normalizedAllowed = this.normalizePath(allowedPath);
    if (normalizedAllowed === '/') {
      return false;
    }
    return normalizedAllowed === requestedPath || requestedPath.startsWith(`${normalizedAllowed}/`);
  }

  private activeSession(): LoginSession | null {
    const session = this.state();
    if (
      session?.tokenExpiresAt !== null &&
      session?.tokenExpiresAt !== undefined &&
      Date.now() >= session.tokenExpiresAt &&
      !session.refresh_token
    ) {
      this.logout();
      return null;
    }

    return session;
  }

  private restore(): LoginSession | null {
    if (typeof window === 'undefined') {
      return null;
    }

    try {
      const serialized = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!serialized) {
        return null;
      }

      const candidate = JSON.parse(serialized) as Partial<LoginSession>;
      if (
        typeof candidate.access_token !== 'string' ||
        typeof candidate.email !== 'string' ||
        !Array.isArray(candidate.getModuleDTO)
      ) {
        this.removeStoredSession();
        return null;
      }

      if (
        typeof candidate.tokenExpiresAt === 'number' &&
        Date.now() >= candidate.tokenExpiresAt &&
        typeof candidate.refresh_token !== 'string'
      ) {
        this.removeStoredSession();
        return null;
      }

      return {
        access_token: candidate.access_token,
        refresh_token: typeof candidate.refresh_token === 'string' ? candidate.refresh_token : null,
        email: candidate.email,
        idUser: candidate.idUser ?? null,
        getModeDTO: candidate.getModeDTO ?? null,
        getModuleDTO: candidate.getModuleDTO,
        expired: candidate.expired ?? false,
        tokenExpiresAt: candidate.tokenExpiresAt ?? null,
      };
    } catch {
      this.removeStoredSession();
      return null;
    }
  }

  private persist(session: LoginSession): void {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      // Persist only the access token and UI session data; never credentials or refresh token.
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Keep the in-memory session if browser storage is unavailable.
    }
  }

  private removeStoredSession(): void {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // No-op when browser storage is unavailable.
    }
  }

  private readTokenExpiration(token: string): number | null {
    try {
      const encodedPayload = token.split('.')[1];
      if (!encodedPayload) {
        return null;
      }

      const base64 = encodedPayload
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(encodedPayload.length / 4) * 4, '=');
      const payload = JSON.parse(window.atob(base64)) as { exp?: unknown };
      return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    } catch {
      return null;
    }
  }

  private normalizePath(path: string | null | undefined): string {
    const pathOnly = (path ?? '').split(/[?#]/, 1)[0];
    const normalized = `/${pathOnly.split('/').filter(Boolean).join('/')}`;
    return normalized === '/' ? normalized : normalized.replace(/\/$/, '');
  }
}
