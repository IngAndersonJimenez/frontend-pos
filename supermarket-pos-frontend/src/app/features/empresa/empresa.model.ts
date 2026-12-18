export interface Empresa {
  id: number;
  tipoDocumento: string;
  numeroDocumento: string;
  razonSocial: string;
  nombreComercial: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
  creadoEn: string | null;
  actualizadoEn: string | null;
}

export interface EmpresaRequest {
  idUser: number;
  tipoDocumento: string;
  numeroDocumento: string;
  razonSocial: string;
  nombreComercial: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
}
