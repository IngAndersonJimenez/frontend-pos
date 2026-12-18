import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResult } from '../../shared/ui/admin-ui.models';
import {
  DevolucionCompra,
  DevolucionVenta,
  ProcesarDevolucionCompraRequest,
  ProcesarDevolucionVentaRequest,
  RegistrarDevolucionCompraRequest,
  RegistrarDevolucionVentaRequest,
} from './devolucion.model';

@Injectable({ providedIn: 'root' })
export class DevolucionApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');

  // Devoluciones de venta
  listarVentas(page = 0, size = 15): Observable<PageResult<DevolucionVenta>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<DevolucionVenta>>(`${this.baseUrl}/v1/devoluciones-venta`, { params });
  }

  registrarVenta(request: RegistrarDevolucionVentaRequest): Observable<DevolucionVenta> {
    return this.http.post<DevolucionVenta>(`${this.baseUrl}/v1/devoluciones-venta`, request);
  }

  procesarVenta(id: number, request: ProcesarDevolucionVentaRequest): Observable<DevolucionVenta> {
    return this.http.post<DevolucionVenta>(`${this.baseUrl}/v1/devoluciones-venta/${id}/procesar`, request);
  }

  anularVenta(id: number): Observable<DevolucionVenta> {
    return this.http.post<DevolucionVenta>(`${this.baseUrl}/v1/devoluciones-venta/${id}/anular`, null);
  }

  // Devoluciones de compra
  listarCompras(page = 0, size = 15): Observable<PageResult<DevolucionCompra>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<DevolucionCompra>>(`${this.baseUrl}/v1/devoluciones-compra`, { params });
  }

  registrarCompra(request: RegistrarDevolucionCompraRequest): Observable<DevolucionCompra> {
    return this.http.post<DevolucionCompra>(`${this.baseUrl}/v1/devoluciones-compra`, request);
  }

  procesarCompra(id: number, request: ProcesarDevolucionCompraRequest): Observable<DevolucionCompra> {
    return this.http.post<DevolucionCompra>(`${this.baseUrl}/v1/devoluciones-compra/${id}/procesar`, request);
  }

  anularCompra(id: number): Observable<DevolucionCompra> {
    return this.http.post<DevolucionCompra>(`${this.baseUrl}/v1/devoluciones-compra/${id}/anular`, null);
  }
}
