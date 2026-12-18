import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { Sucursal, SucursalRequest } from './sucursal.model';

@Injectable({ providedIn: 'root' })
export class SucursalApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/sucursales`;

  listar(page: number, size: number, q: string, empresaId: number): Observable<PageResult<Sucursal>> {
    let params = new HttpParams().set('page', page).set('size', size).set('empresaId', empresaId);
    if (q) params = params.set('q', q);
    return this.http.get<PageResult<Sucursal>>(this.endpoint, { params });
  }

  consultar(id: number, empresaId: number): Observable<Sucursal> {
    return this.http.get<Sucursal>(`${this.endpoint}/${id}/empresa/${empresaId}`);
  }

  crear(request: SucursalRequest, empresaId: number): Observable<Sucursal> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.post<Sucursal>(this.endpoint, request, { params });
  }

  actualizar(id: number, empresaId: number, request: SucursalRequest): Observable<Sucursal> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.put<Sucursal>(`${this.endpoint}/${id}`, request, { params });
  }

  cambiarEstado(id: number, empresaId: number, activo: boolean): Observable<Sucursal> {
    const params = new HttpParams().set('empresaId', empresaId).set('activo', activo);
    return this.http.patch<Sucursal>(`${this.endpoint}/${id}/activo`, null, { params });
  }
}
