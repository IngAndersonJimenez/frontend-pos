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

export type EstadoReposicion = 'AGOTADO' | 'BAJO';

export interface ProductoReposicion {
  productoId: number;
  sku: string;
  descripcion: string;
  bodegaId: number;
  bodegaNombre: string;
  stockActual: number;
  stockMinimo: number;
  sugeridoReponer: number;
  unidadesVendidasPeriodo: number;
  estado: EstadoReposicion;
}

export interface VentaCategoriaResumen {
  categoriaId: number;
  categoria: string;
  unidades: number;
  total: number;
  porcentaje: number;
}

export interface RentabilidadPeriodo {
  ventasTotales: number;
  ventasNetas: number;
  costoEstimadoVentas: number;
  utilidadBrutaEstimada: number;
  margenBrutoPorcentaje: number;
  coberturaCostoPorcentaje: number;
  comprasTotal: number;
  comprasCantidad: number;
  balanceComercial: number;
  gastosPeriodo: number;
  gastosCantidad: number;
  utilidadNetaOperativaEstimada: number;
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
  productosPorReponer: ProductoReposicion[];
  ventasPorCategoria: VentaCategoriaResumen[];
  rentabilidadPeriodo: RentabilidadPeriodo | null;
}
