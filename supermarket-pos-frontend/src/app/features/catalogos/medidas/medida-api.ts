import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { Medida, MedidaRequest } from './medida.model';

@Injectable({ providedIn: 'root' })
export class MedidaApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/medidas`;
  listar(page: number, size: number): Observable<PageResult<Medida>> { return this.http.get<PageResult<Medida>>(this.endpoint, { params: new HttpParams().set('page', page).set('size', size) }); }
  consultar(id: number): Observable<Medida> { return this.http.get<Medida>(`${this.endpoint}/${id}`); }
  crear(request: MedidaRequest): Observable<Medida> { return this.http.post<Medida>(this.endpoint, request); }
  actualizar(id: number, request: MedidaRequest): Observable<Medida> { return this.http.put<Medida>(`${this.endpoint}/${id}`, request); }
  cambiarEstado(id: number, activo: boolean): Observable<Medida> { return this.http.patch<Medida>(`${this.endpoint}/${id}/activo`, null, { params: { activo } }); }
}
