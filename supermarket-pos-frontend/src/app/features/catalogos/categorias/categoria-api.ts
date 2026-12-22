import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { Categoria, CategoriaRequest } from './categoria.model';

@Injectable({ providedIn: 'root' })
export class CategoriaApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/categorias`;

  listar(page: number, size: number, q?: string): Observable<PageResult<Categoria>> {
    let params = new HttpParams().set('page', page).set('size', size);
    const trimmed = q?.trim();
    if (trimmed) {
      params = params.set('q', trimmed);
    }
    return this.http.get<PageResult<Categoria>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<Categoria> {
    return this.http.get<Categoria>(`${this.endpoint}/${id}`);
  }

  crear(request: CategoriaRequest): Observable<Categoria> {
    return this.http.post<Categoria>(this.endpoint, request);
  }

  actualizar(id: number, request: CategoriaRequest): Observable<Categoria> {
    return this.http.put<Categoria>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<Categoria> {
    return this.http.patch<Categoria>(`${this.endpoint}/${id}/activo`, null, { params: { activo } });
  }
}
