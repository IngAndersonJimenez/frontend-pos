import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResult } from '../../shared/ui/admin-ui.models';
import {
  CompraDetalle,
  CompraRequest,
  CompraResumen,
  ContabilizarCompraRequest,
  ImportacionFacturaXml,
} from './compra.model';

@Injectable({ providedIn: 'root' })
export class CompraApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/compras`;

  listar(filters: {
    sucursalId?: number | null;
    proveedorId?: number | null;
    estado?: string;
    q?: string;
    desde?: string;
    hasta?: string;
    page?: number;
    size?: number;
  } = {}): Observable<PageResult<CompraResumen>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 0)
      .set('size', filters.size ?? 15);
    if (filters.sucursalId) params = params.set('sucursalId', filters.sucursalId);
    if (filters.proveedorId) params = params.set('proveedorId', filters.proveedorId);
    if (filters.estado) params = params.set('estado', filters.estado);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters.desde) params = params.set('desde', filters.desde);
    if (filters.hasta) params = params.set('hasta', filters.hasta);
    return this.http.get<PageResult<CompraResumen>>(this.endpoint, { params });
  }

  consultar(id: number): Observable<CompraDetalle> {
    return this.http.get<CompraDetalle>(`${this.endpoint}/${id}`);
  }

  crearBorrador(request: CompraRequest): Observable<CompraDetalle> {
    return this.http.post<CompraDetalle>(this.endpoint, request);
  }

  actualizarBorrador(id: number, request: CompraRequest): Observable<CompraDetalle> {
    return this.http.put<CompraDetalle>(`${this.endpoint}/${id}`, request);
  }

  contabilizar(id: number, request: ContabilizarCompraRequest): Observable<CompraDetalle> {
    return this.http.post<CompraDetalle>(`${this.endpoint}/${id}/contabilizar`, request);
  }

  anular(id: number): Observable<CompraDetalle> {
    return this.http.post<CompraDetalle>(`${this.endpoint}/${id}/anular`, null);
  }

  importarXml(archivo: File): Observable<ImportacionFacturaXml> {
    const formData = new FormData();
    formData.append('archivo', archivo);
    return this.http.post<ImportacionFacturaXml>(`${this.endpoint}/importar-xml`, formData);
  }

  importarPdf(archivo: File): Observable<ImportacionFacturaXml> {
    const formData = new FormData();
    formData.append('archivo', archivo);
    return this.http.post<ImportacionFacturaXml>(`${this.endpoint}/importar-pdf`, formData);
  }
}
