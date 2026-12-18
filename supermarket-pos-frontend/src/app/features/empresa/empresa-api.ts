import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Empresa, EmpresaRequest } from './empresa.model';

@Injectable({ providedIn: 'root' })
export class EmpresaApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/empresas/actual`;

  consultarActual(idUser: number): Observable<Empresa> {
    return this.http.get<Empresa>(this.endpoint, {
      params: new HttpParams().set('idUser', idUser),
    });
  }

  guardarActual(request: EmpresaRequest): Observable<Empresa> {
    return this.http.put<Empresa>(this.endpoint, request);
  }
}
