import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ResponseAuthDTO } from '../models/auth-response.model';
import { AuthSession } from './auth-session';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(AuthSession);

  login(email: string, password: string): Observable<ResponseAuthDTO> {
    const formBody = new HttpParams()
      .set('username', email)
      .set('password', password)
      .toString();

    return this.http
      .post<ResponseAuthDTO>(
        `${environment.authApiUrl}/api/generateToken/subscription`,
        formBody,
        {
          headers: new HttpHeaders({
            'Content-Type': 'application/x-www-form-urlencoded',
          }),
        },
      )
      .pipe(
        tap((response) => {
          if (!response?.access_token) {
            throw new Error('La respuesta de autenticación no es válida.');
          }

          this.session.start(response, email);
        }),
      );
  }
}
