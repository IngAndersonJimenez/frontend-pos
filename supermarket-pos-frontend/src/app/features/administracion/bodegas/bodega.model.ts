export interface Bodega {
  id: number;
  sucursalId: number;
  codigo: string;
  nombre: string;
  tipo: string;
  activo: boolean;
}

export interface BodegaRequest {
  sucursalId: number;
  codigo: string;
  nombre: string;
  tipo: string;
}
