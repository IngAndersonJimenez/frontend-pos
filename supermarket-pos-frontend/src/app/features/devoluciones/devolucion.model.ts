export type EstadoProductoDevolucion = 'VENDIBLE' | 'DANADO' | 'VENCIDO' | 'NO_REINGRESA';
export type EstadoDevolucion = 'BORRADOR' | 'APROBADA' | 'PROCESADA' | 'ANULADA';

export interface DevolucionVentaLinea {
  id: number;
  detalleVentaId: number;
  sku: string;
  descripcion: string;
  cantidad: number;
  valorUnitario: number;
  valorTotal: number;
  reintegrarInventario: boolean;
  estadoProducto: EstadoProductoDevolucion | string;
}

export interface DevolucionVenta {
  id: number;
  facturaVentaId: number;
  consecutivoFactura: string;
  fecha: string;
  motivo: string;
  valorTotal: number;
  estado: EstadoDevolucion | string;
  usuarioId: number | null;
  lineas: DevolucionVentaLinea[];
}

export interface LineaDevolucionVentaRequest {
  detalleVentaId: number;
  cantidad: number;
  valorUnitario: number;
  valorTotal: number;
  reintegrarInventario: boolean;
  estadoProducto: EstadoProductoDevolucion;
}

export interface RegistrarDevolucionVentaRequest {
  facturaVentaId: number;
  motivo: string;
  lineas: LineaDevolucionVentaRequest[];
}

export interface ProcesarDevolucionVentaRequest {
  cajaSesionId: number | null;
  reintegrarEfectivoCaja: boolean;
}

export interface DevolucionCompraLinea {
  id: number;
  detalleCompraId: number;
  sku: string;
  descripcion: string;
  cantidad: number;
  costoUnitario: number;
  valorTotal: number;
}

export interface DevolucionCompra {
  id: number;
  facturaCompraId: number;
  numeroFactura: string;
  proveedor: string;
  fecha: string;
  motivo: string;
  valorTotal: number;
  estado: EstadoDevolucion | string;
  usuarioId: number | null;
  lineas: DevolucionCompraLinea[];
}

export interface LineaDevolucionCompraRequest {
  detalleCompraId: number;
  cantidad: number;
  costoUnitario: number;
  valorTotal: number;
}

export interface RegistrarDevolucionCompraRequest {
  facturaCompraId: number;
  motivo: string;
  lineas: LineaDevolucionCompraRequest[];
}

export interface ProcesarDevolucionCompraRequest {
  bodegaId: number;
  ajustarCuentaPorPagar: boolean;
}

export const PRODUCT_RETURN_STATES: { value: EstadoProductoDevolucion; label: string }[] = [
  { value: 'VENDIBLE', label: 'Vendible (reingresa a stock)' },
  { value: 'DANADO', label: 'Dañado (no reingresa)' },
  { value: 'VENCIDO', label: 'Vencido (no reingresa)' },
  { value: 'NO_REINGRESA', label: 'No reingresa' },
];
