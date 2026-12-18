import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { EstadoPromocionFilter, Promocion, PromocionRequest } from './promocion.model';

@Injectable({ providedIn: 'root' })
export class PromocionApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/promociones`;

  listar(
    filters: { estado?: EstadoPromocionFilter; q?: string; page?: number; size?: number } = {},
  ): Observable<PageResult<Promocion>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);
    if (filters.estado && filters.estado !== 'TODAS') {
      params = params.set('estado', filters.estado);
    }
    if (filters.q?.trim()) {
      params = params.set('q', filters.q.trim());
    }
    return this.http.get<PageResult<Promocion>>(this.endpoint, { params });
  }

  crear(request: PromocionRequest): Observable<Promocion> {
    return this.http.post<Promocion>(this.endpoint, request);
  }

  actualizar(id: number, request: PromocionRequest): Observable<Promocion> {
    return this.http.put<Promocion>(`${this.endpoint}/${id}`, request);
  }

  activar(id: number): Observable<Promocion> {
    return this.http.post<Promocion>(`${this.endpoint}/${id}/activar`, null);
  }

  finalizar(id: number): Observable<Promocion> {
    return this.http.post<Promocion>(`${this.endpoint}/${id}/finalizar`, null);
  }

  cancelar(id: number): Observable<Promocion> {
    return this.http.post<Promocion>(`${this.endpoint}/${id}/cancelar`, null);
  }
}
