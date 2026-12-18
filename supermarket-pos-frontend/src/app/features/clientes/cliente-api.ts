import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResult } from '../../shared/ui/admin-ui.models';
import { Cliente, ClienteRequest } from './cliente.model';

@Injectable({ providedIn: 'root' })
export class ClienteApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/clientes`;

  listar(
    empresaId: number,
    filters: { q?: string; activo?: boolean | null; page?: number; size?: number } = {},
  ): Observable<PageResult<Cliente>> {
    let params = new HttpParams()
      .set('empresaId', empresaId)
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 10);

    if (filters.q?.trim()) {
      params = params.set('q', filters.q.trim());
    }
    if (filters.activo !== undefined && filters.activo !== null) {
      params = params.set('activo', filters.activo);
    }

    return this.http.get<PageResult<Cliente>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<Cliente> {
    return this.http.get<Cliente>(`${this.endpoint}/${id}`);
  }

  crear(request: ClienteRequest): Observable<Cliente> {
    return this.http.post<Cliente>(this.endpoint, request);
  }

  actualizar(id: number, request: ClienteRequest): Observable<Cliente> {
    return this.http.put<Cliente>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<Cliente> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<Cliente>(`${this.endpoint}/${id}/activo`, null, { params });
  }
}
