export interface Impuesto {
  id: number;
  codigo: string;
  descripcion: string;
  porcentaje: number;
  tipo: string;
  activo: boolean;
}

export interface ImpuestoRequest {
  codigo: string;
  descripcion: string;
  porcentaje: number;
  tipo: string;
  activo: boolean;
}
