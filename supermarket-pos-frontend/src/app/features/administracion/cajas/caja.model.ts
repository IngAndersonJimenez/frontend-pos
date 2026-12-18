export interface Caja {
  id: number;
  sucursalId: number;
  sucursalCodigo: string;
  sucursalNombre: string;
  sucursalActiva: boolean;
  codigo: string;
  descripcion: string;
  activa: boolean;
}

export interface CajaRequest {
  sucursalId: number;
  codigo: string;
  descripcion: string;
}

export interface SucursalOption {
  id: number;
  codigo: string;
  nombre: string;
  activa: boolean;
}
