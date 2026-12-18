export interface CompraResumen {
  id: number;
  numeroFactura: string;
  estado: 'BORRADOR' | 'CONTABILIZADA' | 'ANULADA' | string;
  proveedorId: number;
  nombreProveedor: string;
  documentoProveedor: string | null;
  empresaId: number;
  sucursalId: number;
  fechaEmision: string;
  fechaEntrega: string | null;
  fechaRegistro: string;
  subtotal: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
}

export interface CompraLinea {
  id: number;
  productoId: number;
  sku: string;
  descripcion: string;
  controlaVencimiento?: boolean;
  cantidadPresentacion: number | string;
  cantidadBase: number | string;
  costoUnitarioBase: number | string;
  subtotal: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
}

export interface CompraDetalle {
  id: number;
  numeroFactura: string;
  estado: string;
  proveedorId: number;
  empresaId: number;
  sucursalId: number;
  fechaEmision: string;
  subtotal: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
  lineas: CompraLinea[];
}

export interface CompraLineaRequest {
  productoId: number;
  presentacionId: number | null;
  cantidad: number;
  costoUnitarioPresentacion: number;
  descuento: number;
}

export interface CompraRequest {
  empresaId: number;
  sucursalId: number;
  proveedorId: number;
  numeroFactura: string;
  fechaEmision: string;
  fechaEntrega: string | null;
  observacion: string | null;
  lineas: CompraLineaRequest[];
}

export interface CompraLoteRequest {
  detalleCompraId: number;
  numeroLote: string;
  fechaFabricacion: string | null;
  fechaVencimiento: string;
}

export interface ContabilizarCompraRequest {
  bodegaId: number;
  lotes: CompraLoteRequest[];
}

export interface ImportacionFacturaLinea {
  numeroLinea: string;
  codigoExterno: string | null;
  codigoEstandar: string | null;
  descripcionXml: string;
  cantidad: number | string;
  costoUnitario: number | string;
  descuento: number | string;
  impuesto: number | string;
  porcentajeImpuesto: number | string;
  totalLinea: number | string;
  productoIdSugerido: number | null;
  skuSugerido: string | null;
  descripcionSugerida: string | null;
  presentacionIdSugerida: number | null;
  metodoEmparejamiento:
    | 'ALIAS_CODIGO_PROVEEDOR'
    | 'ALIAS_DESCRIPCION_XML'
    | 'CODIGO_PROVEEDOR'
    | 'CODIGO_BARRAS'
    | 'SKU'
    | 'NO_ENCONTRADO'
    | string;
}

export interface ImportacionFacturaXml {
  nombreArchivo: string;
  numeroFactura: string | null;
  fechaEmision: string | null;
  fechaVencimiento: string | null;
  cufe: string | null;
  moneda: string;
  proveedorNit: string | null;
  proveedorNombre: string | null;
  proveedorCorreo: string | null;
  proveedorTelefono: string | null;
  proveedorDireccion: string | null;
  proveedorIdSugerido: number | null;
  proveedorNombreSugerido: string | null;
  subtotalXml: number | string;
  descuentoXml: number | string;
  impuestoXml: number | string;
  totalXml: number | string;
  lineas: ImportacionFacturaLinea[];
  advertencias: string[];
}
