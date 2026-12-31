import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import { CrearBorradoresSugeridoRequest } from '../sugerido/sugerido-compra.model';
import {
  CrearOrdenesSugeridoResponse,
  EstadoOrdenCompra,
  OrdenCompraDetalle,
  OrdenCompraResumen,
} from './orden-compra.model';

@Injectable({ providedIn: 'root' })
export class OrdenCompraApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/ordenes-compra`;

  listar(filters: {
    bodegaId?: number | null;
    proveedorId?: number | null;
    estado?: EstadoOrdenCompra | '';
    q?: string;
    page?: number;
    size?: number;
  } = {}): Observable<PageResult<OrdenCompraResumen>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);
    if (filters.bodegaId) params = params.set('bodegaId', filters.bodegaId);
    if (filters.proveedorId) params = params.set('proveedorId', filters.proveedorId);
    if (filters.estado) params = params.set('estado', filters.estado);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    return this.http.get<PageResult<OrdenCompraResumen>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<OrdenCompraDetalle> {
    return this.http.get<OrdenCompraDetalle>(`${this.endpoint}/${id}`);
  }

  crearDesdeSugerido(request: CrearBorradoresSugeridoRequest): Observable<CrearOrdenesSugeridoResponse> {
    return this.http.post<CrearOrdenesSugeridoResponse>(`${this.endpoint}/desde-sugerido`, request);
  }

  aprobar(id: number): Observable<OrdenCompraDetalle> {
    return this.http.post<OrdenCompraDetalle>(`${this.endpoint}/${id}/aprobar`, null);
  }

  marcarEnviada(id: number): Observable<OrdenCompraDetalle> {
    return this.http.post<OrdenCompraDetalle>(`${this.endpoint}/${id}/enviar`, null);
  }

  registrarRecepcion(
    id: number,
    lineas: { detalleOrdenCompraId: number; cantidadRecibidaAhora: number }[],
  ): Observable<OrdenCompraDetalle> {
    return this.http.post<OrdenCompraDetalle>(`${this.endpoint}/${id}/recepciones`, { lineas });
  }

  cancelar(id: number): Observable<OrdenCompraDetalle> {
    return this.http.post<OrdenCompraDetalle>(`${this.endpoint}/${id}/cancelar`, null);
  }

  generarBorradorCompra(id: number): Observable<{ id: number; numeroFactura: string }> {
    return this.http.post<{ id: number; numeroFactura: string }>(`${this.endpoint}/${id}/generar-compra`, null);
  }
}
