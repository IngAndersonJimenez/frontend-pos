import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DashboardPeriodDays, DashboardResumen } from './dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl.replace(/\/$/, '')}/v1/dashboard/resumen`;

  resumen(dias: DashboardPeriodDays = 7): Observable<DashboardResumen> {
    const params = new HttpParams().set('dias', dias);
    return this.http.get<DashboardResumen>(this.endpoint, { params });
  }
}
