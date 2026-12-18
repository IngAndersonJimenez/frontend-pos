import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { Caja, CajaRequest, SucursalOption } from './caja.model';

@Injectable({ providedIn: 'root' })
export class CajaApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');
  private readonly cajasUrl = `${this.baseUrl}/v1/cajas`;
  private readonly sucursalesUrl = `${this.baseUrl}/v1/sucursales/disponibles`;

  listar(page: number, size: number, q: string, empresaId: number): Observable<PageResult<Caja>> {
    let params = new HttpParams().set('page', page).set('size', size).set('empresaId', empresaId);
    if (q) params = params.set('q', q);
    return this.http.get<PageResult<Caja>>(this.cajasUrl, { params });
  }

  consultar(id: number): Observable<Caja> {
    return this.http.get<Caja>(`${this.cajasUrl}/${id}`);
  }

  crear(request: CajaRequest, empresaId: number): Observable<Caja> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.post<Caja>(this.cajasUrl, request, { params });
  }

  actualizar(id: number, empresaId: number, request: CajaRequest): Observable<Caja> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.put<Caja>(`${this.cajasUrl}/${id}`, request, { params });
  }

  cambiarEstado(id: number, empresaId: number, activo: boolean): Observable<Caja> {
    const params = new HttpParams().set('empresaId', empresaId).set('activo', activo);
    return this.http.patch<Caja>(`${this.cajasUrl}/${id}/activo`, null, { params });
  }

  sucursalesDisponibles(page: number, size: number, q: string, empresaId: number): Observable<PageResult<SucursalOption>> {
    let params = new HttpParams().set('page', page).set('size', size).set('empresaId', empresaId);
    if (q) params = params.set('q', q);
    return this.http.get<PageResult<SucursalOption>>(this.sucursalesUrl, { params });
  }
}
