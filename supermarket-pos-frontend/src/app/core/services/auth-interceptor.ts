import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthSession } from './auth-session';
import { AuthTokenService } from './auth-token.service';

const TOKEN_REFRESH_RETRY = new HttpContextToken<boolean>(() => false);

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(AuthSession);
  const tokenService = inject(AuthTokenService);
  const apiBase = environment.apiUrl.replace(/\/$/, '');
  const subscriptionBase = environment.subscriptionApiUrl.replace(/\/$/, '');
  const isProtectedApiRequest =
    request.url === apiBase ||
    request.url.startsWith(`${apiBase}/`) ||
    request.url === subscriptionBase ||
    request.url.startsWith(`${subscriptionBase}/`);

  if (!isProtectedApiRequest) {
    return next(request);
  }

  const sendWithToken = (
    accessToken: string | null,
    isRetry: boolean,
  ): Observable<HttpEvent<unknown>> => {
    const req = accessToken
      ? request.clone({
          setHeaders: { Authorization: `Bearer ${accessToken}` },
          context: isRetry ? request.context.set(TOKEN_REFRESH_RETRY, true) : request.context,
        })
      : request;

    return next(req).pipe(
      catchError((error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 401 &&
          !req.context.get(TOKEN_REFRESH_RETRY) &&
          session.session()?.refresh_token
        ) {
          return tokenService.refreshAccessToken().pipe(
            switchMap((updatedSession) => sendWithToken(updatedSession.access_token, true)),
            // Nunca descartar la pantalla ni el carrito del cajero si falla la renovación.
            catchError(() => throwError(() => error)),
          );
        }

        return throwError(() => error);
      }),
    );
  };

  // Renovación proactiva antes de enviar si el token está próximo a vencer o vencido.
  if (tokenService.needsRefresh()) {
    return tokenService.ensureFreshAccessToken().pipe(
      switchMap((updatedSession) => sendWithToken(updatedSession.access_token, true)),
      // Si el refresh proactivo ya falló, marcamos isRetry=true para no disparar un segundo refresh duplicado en la misma petición.
      catchError(() => sendWithToken(session.accessToken, true)),
    );
  }

  return sendWithToken(session.accessToken, false);
};
