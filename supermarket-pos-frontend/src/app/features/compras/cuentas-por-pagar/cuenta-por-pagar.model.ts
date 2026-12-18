export type EstadoCuentaPorPagar = 'PENDIENTE' | 'VENCIDA' | 'PAGADA' | 'ANULADA';
export type EstadoCuentaPorPagarFilter = 'TODAS' | 'ABIERTAS' | 'VENCIDA' | 'PENDIENTE' | 'PAGADA' | 'ANULADA';

export interface CuentaPorPagar {
  id: number;
  facturaCompraId: number;
  numeroFactura: string;
  proveedorId: number;
  proveedor: string;
  empresaId: number;
  fechaEmision: string;
  fechaVencimiento: string;
  valorOriginal: number;
  saldoPendiente: number;
  estado: EstadoCuentaPorPagar | string;
}

export interface CuentaPorPagarResumen {
  totalPendiente: number;
  totalVencido: number;
  cuentasAbiertas: number;
  cuentasVencidas: number;
  proximasAVencer7Dias: number;
}

export interface PagoCompra {
  id: number;
  cuentaPorPagarId: number;
  facturaCompraId: number;
  numeroFactura: string;
  medioPagoId: number;
  codigoMedioPago: string;
  valorPagado: number;
  fechaPago: string;
  referencia: string | null;
  estado: 'CONFIRMADO' | 'REVERSADO' | string;
  usuarioId: number | null;
}

export interface RegistrarPagoCompraRequest {
  cuentaPorPagarId: number;
  medioPagoId: number;
  valorPagado: number;
  referencia: string | null;
}
