import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResult } from '../../shared/ui/admin-ui.models';
import {
  AjusteInventarioRequest,
  DisponibilidadCompuesto,
  EnsambleCompuesto,
  LoteInventario,
  MovimientoInventario,
  OperacionCompuestoRequest,
  StockItem,
} from './inventario.model';

@Injectable({ providedIn: 'root' })
export class InventarioApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/inventario`;

  consultarBodega(
    bodegaId: number,
    filters: { q?: string; soloConStock?: boolean | null; page?: number; size?: number } = {},
  ): Observable<PageResult<StockItem>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters.soloConStock !== undefined && filters.soloConStock !== null) {
      params = params.set('soloConStock', filters.soloConStock);
    }
    return this.http.get<PageResult<StockItem>>(`${this.endpoint}/bodegas/${bodegaId}`, { params });
  }

  consultarProducto(productoId: number, bodegaId: number): Observable<StockItem> {
    return this.http.get<StockItem>(`${this.endpoint}/productos/${productoId}/bodegas/${bodegaId}`);
  }

  movimientos(
    productoId: number,
    bodegaId: number,
    page = 0,
    size = 15,
  ): Observable<PageResult<MovimientoInventario>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<MovimientoInventario>>(
      `${this.endpoint}/productos/${productoId}/bodegas/${bodegaId}/movimientos`,
      { params },
    );
  }

  lotesBodega(
    bodegaId: number,
    filters: {
      productoId?: number | null;
      diasVencimiento?: number | null;
      soloDisponibles?: boolean;
      page?: number;
      size?: number;
    } = {},
  ): Observable<PageResult<LoteInventario>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15)
      .set('soloDisponibles', filters.soloDisponibles ?? true);
    if (filters.productoId) params = params.set('productoId', filters.productoId);
    if (filters.diasVencimiento !== undefined && filters.diasVencimiento !== null) {
      params = params.set('diasVencimiento', filters.diasVencimiento);
    }
    return this.http.get<PageResult<LoteInventario>>(`${this.endpoint}/bodegas/${bodegaId}/lotes`, { params });
  }

  ajustar(request: AjusteInventarioRequest): Observable<StockItem> {
    return this.http.post<StockItem>(`${this.endpoint}/ajustes`, request);
  }

  disponibilidadCompuesto(productoId: number, bodegaId: number): Observable<DisponibilidadCompuesto> {
    return this.http.get<DisponibilidadCompuesto>(
      `${this.endpoint}/compuestos/${productoId}/bodegas/${bodegaId}/disponibilidad`,
    );
  }

  armarCompuesto(productoId: number, request: OperacionCompuestoRequest): Observable<EnsambleCompuesto> {
    return this.http.post<EnsambleCompuesto>(`${this.endpoint}/compuestos/${productoId}/armar`, request);
  }

  descomponerCompuesto(productoId: number, request: OperacionCompuestoRequest): Observable<EnsambleCompuesto> {
    return this.http.post<EnsambleCompuesto>(`${this.endpoint}/compuestos/${productoId}/descomponer`, request);
  }

  historialEnsambles(
    productoId: number,
    bodegaId: number,
    page = 0,
    size = 15,
  ): Observable<PageResult<EnsambleCompuesto>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<EnsambleCompuesto>>(
      `${this.endpoint}/compuestos/${productoId}/bodegas/${bodegaId}/ensambles`,
      { params },
    );
  }
}
