import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { Impuesto, ImpuestoRequest } from './impuesto.model';

@Injectable({ providedIn: 'root' })
export class ImpuestoApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/impuestos`;
  listar(page: number, size: number): Observable<PageResult<Impuesto>> { return this.http.get<PageResult<Impuesto>>(this.endpoint, { params: new HttpParams().set('page', page).set('size', size) }); }
  consultar(id: number): Observable<Impuesto> { return this.http.get<Impuesto>(`${this.endpoint}/${id}`); }
  crear(request: ImpuestoRequest): Observable<Impuesto> { return this.http.post<Impuesto>(this.endpoint, request); }
  actualizar(id: number, request: ImpuestoRequest): Observable<Impuesto> { return this.http.put<Impuesto>(`${this.endpoint}/${id}`, request); }
  cambiarEstado(id: number, activo: boolean): Observable<Impuesto> { return this.http.patch<Impuesto>(`${this.endpoint}/${id}/activo`, null, { params: { activo } }); }
}
