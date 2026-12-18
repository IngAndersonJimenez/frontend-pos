export type EstadoTransferencia = 'BORRADOR' | 'EN_TRANSITO' | 'RECIBIDA' | 'CANCELADA';

export interface TransferenciaLinea {
  id: number;
  productoId: number;
  sku: string;
  descripcion: string;
  controlaVencimiento: boolean;
  cantidadSolicitada: number;
  cantidadEnviada: number | null;
  cantidadRecibida: number | null;
}

export interface TransferenciaInventario {
  id: number;
  bodegaOrigenId: number;
  bodegaOrigenCodigo: string;
  bodegaOrigenNombre: string;
  bodegaDestinoId: number;
  bodegaDestinoCodigo: string;
  bodegaDestinoNombre: string;
  fechaSolicitud: string;
  fechaConfirmacion: string | null;
  estado: EstadoTransferencia | string;
  usuarioId: number | null;
  observacion: string | null;
  lineas: TransferenciaLinea[];
}

export interface RegistrarTransferenciaRequest {
  bodegaOrigenId: number;
  bodegaDestinoId: number;
  observacion: string | null;
  lineas: { productoId: number; cantidadSolicitada: number }[];
}
