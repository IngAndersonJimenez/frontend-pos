import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { PageResult } from '../../../../shared/ui/admin-ui.models';
import { RegistrarTransferenciaRequest, TransferenciaInventario } from './transferencia.model';

@Injectable({ providedIn: 'root' })
export class TransferenciaApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/transferencias-inventario`;

  listar(page = 0, size = 15): Observable<PageResult<TransferenciaInventario>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PageResult<TransferenciaInventario>>(this.endpoint, { params });
  }

  registrar(request: RegistrarTransferenciaRequest): Observable<TransferenciaInventario> {
    return this.http.post<TransferenciaInventario>(this.endpoint, request);
  }

  despachar(id: number): Observable<TransferenciaInventario> {
    return this.http.post<TransferenciaInventario>(`${this.endpoint}/${id}/despachar`, null);
  }

  recibir(id: number): Observable<TransferenciaInventario> {
    return this.http.post<TransferenciaInventario>(`${this.endpoint}/${id}/recibir`, null);
  }

  cancelar(id: number): Observable<TransferenciaInventario> {
    return this.http.post<TransferenciaInventario>(`${this.endpoint}/${id}/cancelar`, null);
  }
}
