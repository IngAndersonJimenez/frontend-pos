import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { Marca, MarcaRequest } from './marca.model';

@Injectable({ providedIn: 'root' })
export class MarcaApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/marcas`;
  listar(page: number, size: number): Observable<PageResult<Marca>> {
    return this.http.get<PageResult<Marca>>(this.endpoint, { params: new HttpParams().set('page', page).set('size', size) });
  }
  consultar(id: number): Observable<Marca> { return this.http.get<Marca>(`${this.endpoint}/${id}`); }
  crear(request: MarcaRequest): Observable<Marca> { return this.http.post<Marca>(this.endpoint, request); }
  actualizar(id: number, request: MarcaRequest): Observable<Marca> { return this.http.put<Marca>(`${this.endpoint}/${id}`, request); }
  cambiarEstado(id: number, activo: boolean): Observable<Marca> {
    return this.http.patch<Marca>(`${this.endpoint}/${id}/activo`, null, { params: { activo } });
  }
}
