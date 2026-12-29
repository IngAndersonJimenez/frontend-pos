import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ApplicationRole,
  ElectronicBillingActivationStatus,
  PaymentPlanUserInfo,
  PaymentPlanUserInfoList,
  PosTenantUser,
  PrimarySecondaryRoleInfo,
  ResponseGenericDTO,
  SecondUser,
  SecondUserPayload,
  SecondaryUserWithModules,
} from './saas.model';

@Injectable({ providedIn: 'root' })
export class SaasApi {
  private readonly http = inject(HttpClient);
  private readonly subUrl = environment.subscriptionApiUrl.replace(/\/$/, '');
  private readonly posUrl = environment.apiUrl.replace(/\/$/, '');

  // ---- Suscripción y plan (pos-subscription-service) ----
  getSubscriptionByUser(idUser: number): Observable<PaymentPlanUserInfo[]> {
    return this.http
      .get<ResponseGenericDTO<PaymentPlanUserInfoList>>(
        `${this.subUrl}/payment-plan-users/info/user/${idUser}`,
      )
      .pipe(
        map((res) => {
          if (res.resultDTO?.resultCode === 2) {
            return [];
          }
          this.ensureSuccess(res, 'No fue posible consultar la suscripción.');
          return res.resultGeneric?.paymentPlanUserInfoList ?? [];
        }),
      );
  }

  checkSubscriptionExpiration(idPagoPlanUser: number): Observable<{ expired: boolean; message: string }> {
    return this.http
      .get<ResponseGenericDTO<boolean>>(
        `${this.subUrl}/payment-plan-users/check-expiration/idPagoPlanUser/${idPagoPlanUser}`,
      )
      .pipe(
        map((res) => {
          this.ensureSuccess(res, 'No fue posible verificar la vigencia de la suscripción.');
          return {
            expired: Boolean(res.resultGeneric),
            message: res.resultDTO?.resultMessage || 'Verificación completada.',
          };
        }),
      );
  }

  // ---- Roles y usuarios secundarios SaaS + Keycloak (pos-subscription-service) ----
  getApplicationRoles(): Observable<ApplicationRole[]> {
    return this.http
      .get<ResponseGenericDTO<ApplicationRole[]>>(`${this.subUrl}/application-roles/all`)
      .pipe(
        map((res) => {
          if (res.resultDTO?.resultCode === 2) return [];
          this.ensureSuccess(res, 'No fue posible consultar los roles de aplicación.');
          return Array.isArray(res.resultGeneric) ? res.resultGeneric : [];
        }),
      );
  }

  getSecondaryUsersWithModules(adminUserId: number): Observable<SecondaryUserWithModules[]> {
    return this.http
      .get<ResponseGenericDTO<SecondaryUserWithModules[]>>(
        `${this.subUrl}/secondary-role-modules/admin/${adminUserId}`,
      )
      .pipe(
        map((res) => {
          if (res.resultDTO?.resultCode === 2) return [];
          this.ensureSuccess(res, 'No fue posible consultar los usuarios secundarios.');
          return Array.isArray(res.resultGeneric) ? res.resultGeneric : [];
        }),
      );
  }

  createSecondaryUserWithRole(
    adminUserId: number,
    roleId: number,
    payload: SecondUserPayload,
  ): Observable<SecondUser> {
    const params = new HttpParams().set('adminUserId', adminUserId).set('roleId', roleId);
    return this.http
      .post<ResponseGenericDTO<SecondUser>>(`${this.subUrl}/second-users/create-with-role`, payload, { params })
      .pipe(
        map((res) => {
          this.ensureSuccess(res, 'No fue posible crear el usuario secundario.');
          return res.resultGeneric;
        }),
      );
  }

  updateSecondaryUser(idSecondUser: number, payload: SecondUserPayload): Observable<SecondUser> {
    return this.http
      .put<ResponseGenericDTO<SecondUser>>(`${this.subUrl}/second-users/update/${idSecondUser}`, payload)
      .pipe(
        map((res) => {
          this.ensureSuccess(res, 'No fue posible actualizar el usuario secundario.');
          return res.resultGeneric;
        }),
      );
  }

  assignRole(payload: {
    idUser: number;
    idSecondUser: number;
    idApplicationRole: number;
    active: boolean;
  }): Observable<PrimarySecondaryRoleInfo> {
    return this.http
      .post<ResponseGenericDTO<PrimarySecondaryRoleInfo>>(
        `${this.subUrl}/primary-secondary-roles/create`,
        payload,
      )
      .pipe(
        map((res) => {
          this.ensureSuccess(res, 'No fue posible asignar el rol al usuario.');
          return res.resultGeneric;
        }),
      );
  }

  assignModules(payload: {
    idPrimarySecondaryRole: number;
    moduleIds: number[];
    active: boolean;
  }): Observable<string> {
    return this.http
      .post<ResponseGenericDTO<unknown>>(`${this.subUrl}/secondary-role-modules/assign-modules`, payload)
      .pipe(
        map((res) => {
          this.ensureSuccess(res, 'No fue posible asignar los módulos al usuario.');
          return res.resultDTO?.resultMessage || 'Módulos asignados correctamente.';
        }),
      );
  }

  // ---- Usuarios sincronizados en POS (pos/) ----
  listPosUsers(): Observable<PosTenantUser[]> {
    return this.http.get<PosTenantUser[]>(`${this.posUrl}/v1/usuarios`);
  }

  togglePosUserStatus(id: number, activo: boolean): Observable<PosTenantUser> {
    const params = new HttpParams().set('activo', activo);
    return this.http.patch<PosTenantUser>(`${this.posUrl}/v1/usuarios/${id}/activo`, null, { params });
  }

  // ---- Solicitud de activación de Facturación Electrónica (pos-subscription-service) ----
  getElectronicBillingActivationStatus(): Observable<ElectronicBillingActivationStatus | null> {
    return this.http
      .get<ElectronicBillingActivationStatus>(`${this.subUrl}/electronic-billing/activation-request/status`, {
        observe: 'response',
      })
      .pipe(map((res) => (res.status === 204 ? null : (res.body ?? null))));
  }

  submitElectronicBillingActivationRequest(rutFile: File): Observable<ElectronicBillingActivationStatus> {
    const formData = new FormData();
    formData.append('rut', rutFile, rutFile.name);
    return this.http.post<ElectronicBillingActivationStatus>(
      `${this.subUrl}/electronic-billing/activation-request`,
      formData,
    );
  }

  private ensureSuccess(res: ResponseGenericDTO<unknown>, fallback: string): void {
    if (!res?.resultDTO || res.resultDTO.resultCode !== 1) {
      throw new Error(res?.resultDTO?.resultMessage || fallback);
    }
  }
}
