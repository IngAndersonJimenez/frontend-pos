export type DashboardPeriodDays = 7 | 14 | 30;

export interface VentaDiaria {
  fecha: string;
  total: number;
  transacciones: number;
}

export interface VentaMedioPagoResumen {
  codigo: string;
  descripcion: string;
  cantidad: number;
  total: number;
}

export interface ProductoTopVenta {
  productoId: number;
  sku: string;
  descripcion: string;
  cantidad: number;
  total: number;
}

export interface DashboardResumen {
  diasPeriodo: number;
  generadoEn: string;
  ventasHoy: number;
  transaccionesHoy: number;
  ticketPromedioHoy: number;
  ventasPeriodo: number;
  transaccionesPeriodo: number;
  cajasAbiertas: number;
  productosSinStock: number;
  lotesPorVencer30Dias: number;
  cuentasPorPagarPendiente: number;
  cuentasPorPagarVencido: number;
  cuentasPorPagarVencidas: number;
  serieVentas: VentaDiaria[];
  ventasPorMedioPago: VentaMedioPagoResumen[];
  topProductos: ProductoTopVenta[];
}
