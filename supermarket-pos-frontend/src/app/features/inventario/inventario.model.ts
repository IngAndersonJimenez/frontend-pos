export interface StockItem {
  productoId: number;
  bodegaId: number;
  disponible: number | string;
  reservado?: number | string;
  costoPromedio: number | string;
  sku: string | null;
  descripcion: string | null;
  controlaVencimiento: boolean;
  permiteFraccion: boolean;
  esCompuesto?: boolean;
  actualizadoEn: string | null;
}

export interface MovimientoInventario {
  id: number;
  productoId: number;
  bodegaId: number;
  tipo: string;
  cantidad: number | string;
  cantidadFirmada: number | string;
  stockAnterior: number | string;
  stockPosterior: number | string;
  documentoTipo: string | null;
  documentoId: number | null;
  fecha: string;
  observacion: string | null;
  numeroLote: string | null;
}

export interface LoteInventario {
  id: number;
  productoId: number;
  sku: string | null;
  descripcion: string | null;
  bodegaId: number;
  numeroLote: string | null;
  fechaFabricacion: string | null;
  fechaVencimiento: string | null;
  cantidadInicial: number | string;
  cantidadDisponible: number | string;
  cantidadReservada?: number | string;
  costoUnitario: number | string;
  vencido: boolean;
  proximoAVencer: boolean;
}

export interface AjusteInventarioRequest {
  productoId: number;
  bodegaId: number;
  cantidad: number;
  entrada: boolean;
  costoUnitario: number | null;
  observacion: string | null;
  numeroLote: string | null;
  fechaFabricacion: string | null;
  fechaVencimiento: string | null;
}

export interface OperacionCompuestoRequest {
  bodegaId: number;
  cantidad: number;
  observacion: string | null;
}

export interface ComponenteDisponibilidad {
  productoHijoId: number;
  sku: string;
  descripcion: string;
  cantidadPorUnidad: number | string;
  disponibleLibre: number | string;
  reservado: number | string;
  costoPromedio: number | string;
  maximoArmablePorComponente: number | string;
}

export interface DisponibilidadCompuesto {
  productoId: number;
  sku: string;
  descripcion: string;
  bodegaId: number;
  unidadesArmadas: number | string;
  maximoAdicionalArmable: number | string;
  costoReferenciaUnitario: number | string;
  componentes: ComponenteDisponibilidad[];
}

export interface EnsambleCompuesto {
  id: number;
  productoId: number;
  sku: string;
  descripcion: string;
  bodegaId: number;
  tipoOperacion: 'ARMADO' | 'DESCOMPOSICION' | string;
  cantidad: number | string;
  unidadesArmadasResultantes: number | string;
  observacion: string | null;
  fechaOperacion: string;
}
