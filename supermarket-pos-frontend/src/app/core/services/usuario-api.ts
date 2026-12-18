import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface UsuarioSincronizacion {
  id: number;
  empresaId: number;
  nombre: string;
  correo: string;
  creado: boolean;
}

@Injectable({ providedIn: 'root' })
export class UsuarioApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/usuarios/actual/sincronizar`;

  sincronizarActual(idEmpresa: number): Observable<UsuarioSincronizacion> {
    const params = new HttpParams().set('idEmpresa', idEmpresa);
    return this.http.post<UsuarioSincronizacion>(this.endpoint, {}, { params });
  }
}
