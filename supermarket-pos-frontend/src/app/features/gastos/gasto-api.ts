import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResult } from '../../shared/ui/admin-ui.models';
import {
  CategoriaGasto,
  CategoriaGastoRequest,
  Gasto,
  GastoFilterParams,
  GastoRequest,
  GastoResumen,
} from './gasto.model';

@Injectable({ providedIn: 'root' })
export class GastoApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');

  listar(filters: GastoFilterParams = {}): Observable<PageResult<Gasto>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);
    params = this.applyCommonFilters(params, filters);
    if (filters.estado && filters.estado !== 'TODOS') {
      params = params.set('estado', filters.estado);
    }
    return this.http.get<PageResult<Gasto>>(`${this.baseUrl}/v1/gastos`, { params });
  }

  resumen(filters: GastoFilterParams = {}): Observable<GastoResumen> {
    const params = this.applyCommonFilters(new HttpParams(), filters);
    return this.http.get<GastoResumen>(`${this.baseUrl}/v1/gastos/resumen`, { params });
  }

  consultar(id: number): Observable<Gasto> {
    return this.http.get<Gasto>(`${this.baseUrl}/v1/gastos/${id}`);
  }

  crear(request: GastoRequest): Observable<Gasto> {
    return this.http.post<Gasto>(`${this.baseUrl}/v1/gastos`, request);
  }

  actualizar(id: number, request: GastoRequest): Observable<Gasto> {
    return this.http.put<Gasto>(`${this.baseUrl}/v1/gastos/${id}`, request);
  }

  anular(id: number, motivo: string): Observable<Gasto> {
    return this.http.post<Gasto>(`${this.baseUrl}/v1/gastos/${id}/anular`, { motivo });
  }

  listarCategorias(soloActivas?: boolean): Observable<CategoriaGasto[]> {
    let params = new HttpParams();
    if (soloActivas !== undefined) {
      params = params.set('soloActivas', soloActivas);
    }
    return this.http.get<CategoriaGasto[]>(`${this.baseUrl}/v1/categorias-gasto`, { params });
  }

  crearCategoria(request: CategoriaGastoRequest): Observable<CategoriaGasto> {
    return this.http.post<CategoriaGasto>(`${this.baseUrl}/v1/categorias-gasto`, request);
  }

  actualizarCategoria(id: number, request: CategoriaGastoRequest): Observable<CategoriaGasto> {
    return this.http.put<CategoriaGasto>(`${this.baseUrl}/v1/categorias-gasto/${id}`, request);
  }

  private applyCommonFilters(params: HttpParams, filters: GastoFilterParams): HttpParams {
    let next = params;
    if (filters.sucursalId) {
      next = next.set('sucursalId', filters.sucursalId);
    }
    if (filters.categoriaId) {
      next = next.set('categoriaId', filters.categoriaId);
    }
    if (filters.medioPagoId) {
      next = next.set('medioPagoId', filters.medioPagoId);
    }
    if (filters.q?.trim()) {
      next = next.set('q', filters.q.trim());
    }
    if (filters.desde) {
      next = next.set('desde', filters.desde);
    }
    if (filters.hasta) {
      next = next.set('hasta', filters.hasta);
    }
    return next;
  }
}
