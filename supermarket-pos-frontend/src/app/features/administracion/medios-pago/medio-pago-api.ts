import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { MedioPago, MedioPagoRequest } from './medio-pago.model';

@Injectable({ providedIn: 'root' })
export class MedioPagoApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/medios-pago`;

  listar(
    filters: { q?: string; activo?: boolean | null; page?: number; size?: number } = {},
  ): Observable<PageResult<MedioPago>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 10)
      .set('incluirInactivos', 'true');

    if (filters.q?.trim()) {
      params = params.set('q', filters.q.trim());
    }
    if (filters.activo !== undefined && filters.activo !== null) {
      params = params.set('activo', filters.activo);
    }

    return this.http.get<PageResult<MedioPago>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<MedioPago> {
    return this.http.get<MedioPago>(`${this.endpoint}/${id}`);
  }

  crear(request: MedioPagoRequest): Observable<MedioPago> {
    return this.http.post<MedioPago>(this.endpoint, request);
  }

  actualizar(id: number, request: MedioPagoRequest): Observable<MedioPago> {
    return this.http.put<MedioPago>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<MedioPago> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<MedioPago>(`${this.endpoint}/${id}/activo`, null, { params });
  }
}
