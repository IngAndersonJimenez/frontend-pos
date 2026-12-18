import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResult } from '../../shared/ui/admin-ui.models';
import {
  AsociarProductoProveedorRequest,
  HomologacionXml,
  HomologacionXmlItemRequest,
  Proveedor,
  ProveedorRequest,
  SugerirHomologacionLineaRequest,
  SugerirHomologacionLineaResponse,
} from './proveedor.model';

@Injectable({ providedIn: 'root' })
export class ProveedorApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/proveedores`;

  listar(filters: { q?: string; activo?: boolean | null; page?: number; size?: number } = {}): Observable<PageResult<Proveedor>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters.activo !== undefined && filters.activo !== null) {
      params = params.set('activo', filters.activo);
    }
    return this.http.get<PageResult<Proveedor>>(this.endpoint, { params });
  }

  buscar(id: number): Observable<Proveedor> {
    return this.http.get<Proveedor>(`${this.endpoint}/${id}`);
  }

  crear(request: ProveedorRequest): Observable<Proveedor> {
    return this.http.post<Proveedor>(this.endpoint, request);
  }

  actualizar(id: number, request: ProveedorRequest): Observable<Proveedor> {
    return this.http.put<Proveedor>(`${this.endpoint}/${id}`, request);
  }

  cambiarEstado(id: number, activo: boolean): Observable<Proveedor> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<Proveedor>(`${this.endpoint}/${id}/activo`, null, { params });
  }

  asociarProducto(proveedorId: number, request: AsociarProductoProveedorRequest): Observable<void> {
    return this.http.put<void>(`${this.endpoint}/${proveedorId}/productos`, request);
  }

  listarHomologacionesXml(proveedorId: number, q?: string): Observable<HomologacionXml[]> {
    let params = new HttpParams();
    if (q?.trim()) params = params.set('q', q.trim());
    return this.http.get<HomologacionXml[]>(`${this.endpoint}/${proveedorId}/homologaciones-xml`, { params });
  }

  aprenderHomologacionesXml(
    proveedorId: number,
    items: HomologacionXmlItemRequest[],
  ): Observable<HomologacionXml[]> {
    return this.http.post<HomologacionXml[]>(`${this.endpoint}/${proveedorId}/homologaciones-xml/lote`, { items });
  }

  sugerirHomologacionesXml(
    proveedorId: number,
    lineas: SugerirHomologacionLineaRequest[],
  ): Observable<SugerirHomologacionLineaResponse[]> {
    return this.http.post<SugerirHomologacionLineaResponse[]>(
      `${this.endpoint}/${proveedorId}/homologaciones-xml/sugerir`,
      { lineas },
    );
  }

  eliminarHomologacionXml(proveedorId: number, aliasId: number): Observable<void> {
    return this.http.delete<void>(`${this.endpoint}/${proveedorId}/homologaciones-xml/${aliasId}`);
  }
}
