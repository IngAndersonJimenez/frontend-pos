export interface MedioPago {
  id: number;
  codigo: string;
  descripcion: string;
  requiereReferencia: boolean;
  activo: boolean;
}

export interface MedioPagoRequest {
  codigo: string;
  descripcion: string;
  requiereReferencia: boolean;
  activo: boolean | null;
}
