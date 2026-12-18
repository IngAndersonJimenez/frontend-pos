export interface StockItem {
  productoId: number;
  bodegaId: number;
  disponible: number | string;
  costoPromedio: number | string;
  sku: string | null;
  descripcion: string | null;
  controlaVencimiento: boolean;
  permiteFraccion: boolean;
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
