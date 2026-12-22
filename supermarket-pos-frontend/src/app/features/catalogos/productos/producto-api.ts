import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import {
  Agrupacion,
  CrearProductoCompuestoRequest,
  PrecioProducto,
  PrecioProductoRequest,
  Producto,
  ProductoFilter,
  ProductoRequest,
} from './producto.model';

@Injectable({ providedIn: 'root' })
export class ProductoApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');
  private readonly endpoint = `${this.baseUrl}/v1/productos`;

  listar(filter: ProductoFilter = {}): Observable<PageResult<Producto>> {
    let params = new HttpParams()
      .set('page', filter.page ?? 0)
      .set('size', filter.size ?? 10);
    if (filter.q && filter.q.trim()) params = params.set('q', filter.q.trim());
    if (filter.activo !== undefined && filter.activo !== null) params = params.set('activo', filter.activo);
    if (filter.categoriaId !== undefined && filter.categoriaId !== null) {
      params = params.set('categoriaId', filter.categoriaId);
    }
    if (filter.marcaId !== undefined && filter.marcaId !== null) {
      params = params.set('marcaId', filter.marcaId);
    }
    return this.http.get<PageResult<Producto>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<Producto> {
    return this.http.get<Producto>(`${this.endpoint}/${id}`);
  }

  crear(request: ProductoRequest): Observable<Producto> {
    return this.http.post<Producto>(this.endpoint, request);
  }

  crearCompuesto(request: CrearProductoCompuestoRequest): Observable<Producto> {
    return this.http.post<Producto>(`${this.endpoint}/compuestos`, request);
  }

  actualizar(id: number, request: ProductoRequest): Observable<Producto> {
    return this.http.put<Producto>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<void> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<void>(`${this.endpoint}/${id}/activo`, null, { params });
  }

  historialPrecios(productoId: number): Observable<PrecioProducto[]> {
    return this.http.get<PrecioProducto[]>(`${this.endpoint}/${productoId}/precios`);
  }

  registrarPrecio(productoId: number, request: PrecioProductoRequest): Observable<PrecioProducto> {
    return this.http.post<PrecioProducto>(`${this.endpoint}/${productoId}/precios`, request);
  }

  listarAgrupaciones(page = 0, size = 100): Observable<PageResult<Agrupacion>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<Agrupacion>>(`${this.baseUrl}/v1/agrupaciones`, { params });
  }
}
