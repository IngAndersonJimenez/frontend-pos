export interface Sucursal {
  id: number;
  codigo: string;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  ciudad: string | null;
  activo: boolean;
}

export interface SucursalRequest {
  codigo: string;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  ciudad: string | null;
}
