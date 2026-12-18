export interface Marca {
  id: number;
  descripcion: string;
  abreviatura: string | null;
  activo: boolean;
}

export interface MarcaRequest {
  descripcion: string;
  abreviatura: string | null;
  activo: boolean;
}
