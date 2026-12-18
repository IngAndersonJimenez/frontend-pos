export interface Proveedor {
  id: number;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  razonSocial: string;
  nombreComercial: string | null;
  contacto: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  plazoPagoDias: number;
  activo: boolean;
}

export interface ProveedorRequest {
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  razonSocial: string;
  nombreComercial: string | null;
  contacto: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  plazoPagoDias: number;
  activo: boolean;
}

export interface AsociarProductoProveedorRequest {
  productoId: number;
  codigoProductoProveedor: string | null;
  presentacionId: number | null;
  costoReferencia: number | null;
  diasReposicion: number | null;
  proveedorPreferido: boolean;
  activo: boolean;
}

export interface HomologacionXmlItemRequest {
  productoId: number;
  presentacionId: number | null;
  codigoExterno: string | null;
  descripcionXml: string | null;
  ultimoCosto: number | null;
}

export interface HomologacionXml {
  idAlias: number;
  proveedorId: number;
  productoId: number;
  skuProducto: string;
  descripcionProducto: string;
  presentacionId: number | null;
  codigoExterno: string | null;
  descripcionXml: string | null;
  ultimoCosto: number | string | null;
  vecesUsado: number;
  actualizadoEn: string | null;
}

export interface SugerirHomologacionLineaRequest {
  numeroLinea: string;
  codigoExterno: string | null;
  codigoEstandar: string | null;
  descripcionXml: string | null;
}

export interface SugerirHomologacionLineaResponse {
  numeroLinea: string;
  productoIdSugerido: number | null;
  skuSugerido: string | null;
  descripcionSugerida: string | null;
  presentacionIdSugerida: number | null;
  metodoEmparejamiento: string;
}
