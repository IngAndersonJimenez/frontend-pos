export type EstadoOrdenCompra =
  | 'BORRADOR'
  | 'APROBADA'
  | 'ENVIADA'
  | 'RECIBIDA_PARCIAL'
  | 'RECIBIDA_TOTAL'
  | 'CANCELADA';

export interface OrdenCompraResumen {
  id: number;
  numeroOrden: string;
  bodegaId: number;
  bodegaNombre: string;
  sucursalId: number;
  proveedorId: number;
  proveedorNombre: string;
  estado: EstadoOrdenCompra;
  fechaEmision: string;
  fechaEsperada: string | null;
  subtotal: number;
  total: number;
  creadoEn: string;
}

export interface OrdenCompraLinea {
  id: number;
  productoId: number;
  sku: string;
  descripcion: string;
  presentacionId: number | null;
  presentacionNombre: string;
  factorABase: number;
  cantidadOrdenada: number;
  cantidadRecibida: number;
  cantidadPendiente: number;
  costoUnitarioEstimado: number;
  subtotal: number;
  origenSugerido: boolean;
}

export interface OrdenCompraDetalle extends OrdenCompraResumen {
  observacion: string | null;
  fechaAprobacion: string | null;
  fechaEnvio: string | null;
  lineas: OrdenCompraLinea[];
}

export interface CrearOrdenesSugeridoResponse {
  totalOrdenesCreadas: number;
  ordenes: OrdenCompraDetalle[];
}
