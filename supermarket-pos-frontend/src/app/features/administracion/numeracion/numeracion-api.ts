import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { NumeracionDocumento, NumeracionDocumentoRequest } from './numeracion.model';

@Injectable({ providedIn: 'root' })
export class NumeracionApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/numeraciones`;

  listar(
    filters: {
      sucursalId?: number | null;
      tipoDocumento?: string | null;
      activo?: boolean | null;
      q?: string;
      page?: number;
      size?: number;
    } = {},
  ): Observable<PageResult<NumeracionDocumento>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 10);

    if (filters.sucursalId) params = params.set('sucursalId', filters.sucursalId);
    if (filters.tipoDocumento?.trim()) params = params.set('tipoDocumento', filters.tipoDocumento.trim());
    if (filters.activo !== undefined && filters.activo !== null) params = params.set('activo', filters.activo);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());

    return this.http.get<PageResult<NumeracionDocumento>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<NumeracionDocumento> {
    return this.http.get<NumeracionDocumento>(`${this.endpoint}/${id}`);
  }

  crear(request: NumeracionDocumentoRequest): Observable<NumeracionDocumento> {
    return this.http.post<NumeracionDocumento>(this.endpoint, request);
  }

  actualizar(id: number, request: NumeracionDocumentoRequest): Observable<NumeracionDocumento> {
    return this.http.put<NumeracionDocumento>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<NumeracionDocumento> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<NumeracionDocumento>(`${this.endpoint}/${id}/activo`, null, { params });
  }
}
