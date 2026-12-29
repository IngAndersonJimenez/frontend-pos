export interface ResultDTO {
  resultCode: number;
  resultMessage: string;
}

export interface ResponseGenericDTO<T = unknown> {
  resultDTO: ResultDTO;
  resultGeneric: T;
}

export interface ApplicationRole {
  idApplicationRole: number;
  description: string;
  active: boolean;
}

export interface SecondUser {
  idSecondUser: number;
  name: string;
  lastName: string;
  email: string;
  active?: boolean;
}

export interface SecondUserPayload {
  name: string;
  lastName: string;
  email: string;
  active: boolean;
}

export interface AssignedModuleInfo {
  idModulo: number;
  moduloName?: string;
  commercialDescription?: string;
  title?: string;
  path?: string;
  icon?: string;
}

export interface PrimarySecondaryRoleInfo {
  idPrimarySecondaryRole: number;
  applicationRole?: ApplicationRole | null;
  active?: boolean;
}

export interface SecondaryRoleModuleAssignment {
  idSecondaryRoleModule: number;
  primarySecondaryRole?: PrimarySecondaryRoleInfo | null;
  module?: AssignedModuleInfo | null;
  active?: boolean;
}

export interface SecondaryUserWithModules {
  secondUser: SecondUser;
  modules: SecondaryRoleModuleAssignment[];
}

export interface PaymentPlanUserInfo {
  idPagoPlanUser: number;
  idUser: number;
  userEmail: string;
  socialReason: string | null;
  idPlan: number;
  planName: string;
  planDescription: string | null;
  planPrice: number | null;
  planPeriodDescription: string | null;
  planMonths: number | null;
  idPayment: number | null;
  paymentStatus: string | null;
  paymentAmount: number | null;
  startDate: string | null;
  endDate: string | null;
  active: boolean | null;
}

export interface PaymentPlanUserInfoList {
  paymentPlanUserInfoList: PaymentPlanUserInfo[];
}

export interface PosTenantUser {
  id: number;
  empresaId: number;
  nombre: string;
  correo: string;
  usuarioLogin: string;
  activo: boolean;
  creadoEn: string | null;
}

export interface ElectronicBillingActivationStatus {
  id: number;
  estado: 'PENDIENTE' | 'EN_PROCESO' | 'HABILITADA' | 'RECHAZADA';
  nombreArchivoRut: string;
  tamanoArchivoBytes: number;
  correoEnviado: boolean;
  creadoEn: string;
  actualizadoEn: string | null;
}
