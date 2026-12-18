import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Bodega, BodegaRequest } from './bodega.model';

@Injectable({ providedIn: 'root' })
export class BodegaApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/bodegas`;

  listarPorSucursal(sucursalId: number): Observable<Bodega[]> {
    const params = new HttpParams().set('sucursalId', sucursalId);
    return this.http.get<Bodega[]>(this.endpoint, { params });
  }

  consultar(id: number): Observable<Bodega> {
    return this.http.get<Bodega>(`${this.endpoint}/${id}`);
  }

  crear(request: BodegaRequest): Observable<Bodega> {
    return this.http.post<Bodega>(this.endpoint, request);
  }

  actualizar(id: number, request: BodegaRequest): Observable<Bodega> {
    return this.http.put<Bodega>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<Bodega> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<Bodega>(`${this.endpoint}/${id}/activo`, null, { params });
  }
}
