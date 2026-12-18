export interface GetModeDTO {
  id: number;
  descripcion: string;
}

export interface GetSubModuleDTO {
  idSubModulo: number;
  submoduloName: string;
  commercialDescription: string;
  title: string;
  path: string;
  icon: string;
  activo: boolean;
}

export interface GetModuleAndSubModuleDTO {
  idModulo: number;
  moduloName: string;
  commercialDescription: string;
  title: string;
  path: string;
  icon: string;
  subModuleDTOList: GetSubModuleDTO[];
}

/** Contract returned by SpringBootKeyCloack.ResponseAuthDTO. */
export interface ResponseAuthDTO {
  access_token: string;
  refresh_token?: string;
  getModeDTO: GetModeDTO | null;
  idUser: number | null;
  getModuleDTO: GetModuleAndSubModuleDTO[];
  expired: boolean;
}

export interface LoginSession {
  access_token: string;
  refresh_token: string | null;
  email: string;
  idUser: number | null;
  getModeDTO: GetModeDTO | null;
  getModuleDTO: GetModuleAndSubModuleDTO[];
  expired: boolean;
  tokenExpiresAt: number | null;
}
