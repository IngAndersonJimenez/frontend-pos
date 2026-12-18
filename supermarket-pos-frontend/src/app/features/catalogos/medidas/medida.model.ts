export interface Medida {
  id: number;
  descripcion: string;
  abreviatura: string;
  tipoMedida: string;
  activo: boolean;
}

export interface MedidaRequest {
  descripcion: string;
  abreviatura: string;
  tipoMedida: string;
  activo: boolean;
}
