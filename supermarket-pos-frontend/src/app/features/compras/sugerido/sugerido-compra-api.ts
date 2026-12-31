import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ClaseAbc,
  CrearBorradoresSugeridoRequest,
  CrearBorradoresSugeridoResponse,
  PrioridadSugerido,
  SugeridoCompraResponse,
  TipoSugerido,
} from './sugerido-compra.model';

@Injectable({ providedIn: 'root' })
export class SugeridoCompraApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/compras/sugerido`;

  calcular(filters: {
    bodegaId: number;
    proveedorId?: number | null;
    mesesHistorial?: number;
    diasCobertura?: number;
    nivelServicioZ?: number;
    usarZPorAbc?: boolean;
    tipoSugerido?: TipoSugerido;
    claseAbc?: ClaseAbc | '';
    soloReponer?: boolean;
    prioridad?: PrioridadSugerido | '';
    q?: string;
  }): Observable<SugeridoCompraResponse> {
    let params = new HttpParams().set('bodegaId', filters.bodegaId);
    if (filters.proveedorId) params = params.set('proveedorId', filters.proveedorId);
    if (filters.mesesHistorial) params = params.set('mesesHistorial', filters.mesesHistorial);
    if (filters.diasCobertura) params = params.set('diasCobertura', filters.diasCobertura);
    if (filters.nivelServicioZ !== undefined && filters.nivelServicioZ !== null) {
      params = params.set('nivelServicioZ', filters.nivelServicioZ);
    }
    if (filters.usarZPorAbc !== undefined) {
      params = params.set('usarZPorAbc', filters.usarZPorAbc);
    }
    if (filters.tipoSugerido) params = params.set('tipoSugerido', filters.tipoSugerido);
    if (filters.claseAbc) params = params.set('claseAbc', filters.claseAbc);
    if (filters.soloReponer !== undefined) params = params.set('soloReponer', filters.soloReponer);
    if (filters.prioridad) params = params.set('prioridad', filters.prioridad);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    return this.http.get<SugeridoCompraResponse>(this.endpoint, { params });
  }

  crearBorradores(request: CrearBorradoresSugeridoRequest): Observable<CrearBorradoresSugeridoResponse> {
    return this.http.post<CrearBorradoresSugeridoResponse>(`${this.endpoint}/borradores`, request);
  }
}
