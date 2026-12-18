import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PageResult } from '../../../shared/ui/admin-ui.models';
import {
  CuentaPorPagar,
  CuentaPorPagarResumen,
  EstadoCuentaPorPagarFilter,
  PagoCompra,
  RegistrarPagoCompraRequest,
} from './cuenta-por-pagar.model';

@Injectable({ providedIn: 'root' })
export class CuentaPorPagarApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');

  listar(
    filters: {
      proveedorId?: number | null;
      estado?: EstadoCuentaPorPagarFilter;
      q?: string;
      page?: number;
      size?: number;
    } = {},
  ): Observable<PageResult<CuentaPorPagar>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);

    if (filters.proveedorId) {
      params = params.set('proveedorId', filters.proveedorId);
    }
    if (filters.estado && filters.estado !== 'TODAS') {
      params = params.set('estado', filters.estado);
    }
    if (filters.q?.trim()) {
      params = params.set('q', filters.q.trim());
    }

    return this.http.get<PageResult<CuentaPorPagar>>(`${this.baseUrl}/v1/cuentas-por-pagar`, { params });
  }

  resumen(): Observable<CuentaPorPagarResumen> {
    return this.http.get<CuentaPorPagarResumen>(`${this.baseUrl}/v1/cuentas-por-pagar/resumen`);
  }

  consultar(id: number): Observable<CuentaPorPagar> {
    return this.http.get<CuentaPorPagar>(`${this.baseUrl}/v1/cuentas-por-pagar/${id}`);
  }

  pagosPorCuenta(cuentaId: number, page = 0, size = 20): Observable<PageResult<PagoCompra>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<PagoCompra>>(
      `${this.baseUrl}/v1/pagos-compra/cuentas/${cuentaId}`,
      { params },
    );
  }

  registrarPago(request: RegistrarPagoCompraRequest): Observable<PagoCompra> {
    return this.http.post<PagoCompra>(`${this.baseUrl}/v1/pagos-compra`, request);
  }

  reversarPago(pagoId: number): Observable<PagoCompra> {
    return this.http.post<PagoCompra>(`${this.baseUrl}/v1/pagos-compra/${pagoId}/reversar`, null);
  }
}
