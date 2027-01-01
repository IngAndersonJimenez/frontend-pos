export type TipoCodigoBarras = 'EAN13' | 'EAN8' | 'UPC' | 'INTERNO' | 'OTRO';

export interface CodigoBarras {
  id: number;
  codigoBarras: string;
  tipoCodigo: TipoCodigoBarras | string;
  factorConversion: number;
  principal: boolean;
  activo: boolean;
}

export interface CodigoBarrasRequest {
  codigoBarras: string;
  tipoCodigo: TipoCodigoBarras | string;
  factorConversion: number;
  principal: boolean;
  activo: boolean;
}

export interface PresentacionProducto {
  id: number;
  nombre: string;
  medidaId: number;
  factorABase: number;
  descuentoVolumenPct?: number | null;
  permiteCompra: boolean;
  permiteVenta: boolean;
  activo: boolean;
}

export interface PresentacionProductoRequest {
  nombre: string;
  medidaId: number;
  factorABase: number;
  descuentoVolumenPct?: number | null;
  permiteCompra: boolean;
  permiteVenta: boolean;
  activo: boolean;
}

export interface ProductoImpuesto {
  impuestoId: number;
  codigo?: string | null;
  descripcion?: string | null;
  porcentaje?: number | null;
  tipo?: 'PORCENTAJE' | 'VALOR_FIJO' | string | null;
  valorEspecifico: number | null;
  incluidoEnPrecio: boolean;
  activo: boolean;
}

export interface ProductoImpuestoRequest {
  impuestoId: number;
  valorEspecifico: number | null;
  incluidoEnPrecio: boolean;
  activo: boolean;
}

export interface PrecioProducto {
  id: number;
  productoId: number;
  precioVenta: number;
  precioCompraReferencia: number | null;
  fechaInicio: string;
  fechaFin: string | null;
  motivo: string | null;
  usuarioId: number | null;
}

export interface PrecioProductoRequest {
  precioVenta: number;
  precioCompraReferencia: number | null;
  motivo: string | null;
}

export interface Agrupacion {
  id: number;
  descripcion: string;
  abreviatura: string | null;
  activo: boolean;
}

export interface ProductoComponente {
  productoHijoId: number;
  sku: string;
  descripcion: string;
  cantidad: number;
}

export interface ProductoComponenteRequest {
  productoHijoId: number;
  cantidad: number;
}

export interface Producto {
  id: number;
  sku: string;
  descripcion: string;
  nombreFactura: string | null;
  marcaId: number | null;
  categoriaId: number | null;
  agrupacionId: number | null;
  medidaInventarioId: number;
  permiteFraccion: boolean;
  controlaVencimiento: boolean;
  esCompuesto?: boolean;
  gramosAzucar: number | null;
  activo: boolean;
  precioVenta: number | null;
  codigosBarras: CodigoBarras[];
  presentaciones: PresentacionProducto[];
  impuestos: ProductoImpuesto[];
  componentes?: ProductoComponente[];
}

export interface CrearProductoCompuestoRequest {
  sku: string;
  descripcion: string;
  nombreFactura: string | null;
  marcaId: number | null;
  categoriaId: number | null;
  agrupacionId: number | null;
  medidaInventarioId: number;
  precioVenta: number | null;
  motivoPrecio: string | null;
  bodegaId: number;
  cantidadInicial: number;
  observacionArmado: string | null;
  codigosBarras: CodigoBarrasRequest[];
  impuestos: ProductoImpuestoRequest[];
  componentes: ProductoComponenteRequest[];
}

export interface ProductoRequest {
  sku: string;
  descripcion: string;
  nombreFactura: string | null;
  marcaId: number | null;
  categoriaId: number | null;
  agrupacionId: number | null;
  medidaInventarioId: number;
  permiteFraccion: boolean;
  controlaVencimiento: boolean;
  gramosAzucar: number | null;
  activo: boolean;
  precioVenta: number | null;
  precioCompraReferencia: number | null;
  motivoPrecio: string | null;
  codigosBarras: CodigoBarrasRequest[];
  presentaciones: PresentacionProductoRequest[];
  impuestos: ProductoImpuestoRequest[];
}

export interface ProductoFilter {
  page?: number;
  size?: number;
  q?: string;
  activo?: boolean | null;
  categoriaId?: number | null;
  marcaId?: number | null;
}
