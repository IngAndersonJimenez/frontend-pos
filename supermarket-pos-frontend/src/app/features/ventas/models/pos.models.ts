export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface ProductPresentation {
  id: number;
  nombre: string;
  medidaId: number;
  factorABase: number | string;
  descuentoVolumenPct?: number | string | null;
  permiteCompra: boolean;
  permiteVenta: boolean;
  activo: boolean;
}

export interface ProductBarcode {
  id: number;
  codigoBarras: string;
  tipoCodigo: string;
  factorConversion: number | string;
  principal: boolean;
  activo: boolean;
}

export interface Product {
  id: number;
  sku: string;
  descripcion: string;
  nombreFactura: string | null;
  precioVenta: number | string | null;
  permiteFraccion: boolean;
  activo: boolean;
  impuestos?: ProductTax[];
  presentaciones?: ProductPresentation[];
  codigosBarras?: ProductBarcode[];
}

export interface ProductTax {
  impuestoId: number;
  codigo?: string | null;
  descripcion?: string | null;
  porcentaje?: number | string | null;
  tipo?: 'PORCENTAJE' | 'VALOR_FIJO' | string | null;
  valorEspecifico: number | string | null;
  incluidoEnPrecio: boolean;
  activo: boolean;
}

export interface ProductSuggestion {
  id: number;
  sku: string;
  descripcion: string;
  nombreFactura: string | null;
  codigoBarras: string | null;
  precioVenta: number | string | null;
}

export interface Customer {
  id: number;
  empresaId: number;
  nombre: string;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  correo?: string | null;
  telefono?: string | null;
  direccion?: string | null;
  activo: boolean;
}

export interface CustomerRequest {
  empresaId: number;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombre: string;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

export interface ElectronicBillingConfig {
  id: number | null;
  empresaId: number;
  proveedor: string;
  ambiente: 'PRUEBAS' | 'PRODUCCION' | string;
  urlApi: string | null;
  usuarioApi: string | null;
  tieneClaveConfigurada: boolean;
  prefijoDefecto: string;
  ciudadDefecto: string;
  codigoMunicipioDefecto: string;
  notaDefecto: string | null;
  habilitado: boolean;
  envioAutomatico: boolean;
  facturasLimite?: number | null;
  facturasEmitidas?: number | null;
  facturasDisponibles?: number | null;
  origenConfiguracion?: 'TP_CONFIGURACION' | 'CONFIGURACION_EMPRESA' | string;
  bloqueadoPorDemo?: boolean;
}

export interface ElectronicBillingConfigRequest {
  proveedor?: string;
  ambiente?: 'PRUEBAS' | 'PRODUCCION' | string;
  urlApi?: string | null;
  usuarioApi?: string | null;
  claveApi?: string | null;
  prefijoDefecto?: string;
  ciudadDefecto?: string;
  codigoMunicipioDefecto?: string;
  notaDefecto: string | null;
  habilitado?: boolean;
  envioAutomatico: boolean;
}

export interface ElectronicDocumentResponse {
  id: number;
  facturaVentaId: number;
  consecutivoVenta: string;
  nombreCliente: string | null;
  documentoCliente: string | null;
  correoDestino: string | null;
  tipoDocumentoElectronico: string;
  proveedor: string;
  prefijo: string;
  numeroInterno: string;
  numeroDocumentoExterno: string | null;
  tascode: string | null;
  cufe: string | null;
  estado: string;
  codigoRespuesta: number | null;
  mensajeRespuesta: string | null;
  urlPdf: string | null;
  urlXml: string | null;
  intentos: number;
  ultimoEnvioEn: string | null;
  aceptadoEn: string | null;
  creadoEn: string;
}

export interface PaymentMethod {
  id: number;
  codigo: string;
  descripcion: string;
  requiereReferencia: boolean;
  activo: boolean;
}

export interface CashSession {
  id: number;
  cajaId: number;
  codigoCaja: string;
  sucursalId: number;
  estado: string;
  apertura: string;
  cierre: string | null;
  saldoInicial: number | string;
  efectivoEsperado: number | string | null;
  efectivoContado: number | string | null;
  diferencia: number | string | null;
  requiereCierreAnterior?: boolean;
}

export interface CashMovement {
  id: number;
  sesionId: number;
  tipo: string;
  concepto: string;
  valor: number | string;
  naturaleza: string;
  referencia: string | null;
  documentoTipo: string | null;
  documentoId: number | null;
  fecha: string;
}

export interface CashSessionPaymentBreakdown {
  codigo: string;
  descripcion: string;
  cantidadPagos: number;
  total: number | string;
}

export interface CashSessionSummary {
  sesionId: number;
  saldoInicial: number | string;
  efectivoEsperado: number | string;
  totalVentasPagadas: number | string;
  cantidadVentasPagadas: number;
  pagosPorMedio: CashSessionPaymentBreakdown[];
}

export interface InventoryStock {
  productoId: number;
  bodegaId: number;
  disponible: number | string;
  costoPromedio: number | string;
}

export interface CartLine {
  product: Product;
  quantity: number;
  discount: number;
  availableStock?: number | null;
  presentationId?: number | null;
  presentationFactor?: number;
  presentationDiscountPct?: number;
  presentationName?: string | null;
}

export interface SaleLineRequest {
  productoId: number;
  presentacionId: number | null;
  cantidad: number;
  descuento: number;
}

export interface SalePaymentRequest {
  medioPagoId: number;
  valor: number;
  referencia: string | null;
}

export interface SaleQuoteRequest {
  empresaId: number;
  sucursalId: number;
  bodegaId: number;
  lineas: SaleLineRequest[];
}

export interface SaleQuoteResponse {
  cantidadTotal: number | string;
  subtotal: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
  lineas: SaleLineResponse[];
}

export interface SaleCheckoutRequest {
  empresaId: number;
  sucursalId: number;
  bodegaId: number;
  clienteId: number | null;
  consecutivo?: string | null;
  tipoDocumento: string;
  numeroDocumentoCliente: string | null;
  nombreClienteSnapshot: string | null;
  cajaSesionId: number;
  lineas: SaleLineRequest[];
  pagos: SalePaymentRequest[];
  idempotencyKey?: string | null;
}

export interface SaleLineResponse {
  id: number | null;
  productoId: number;
  sku: string;
  descripcion: string;
  cantidad: number | string;
  cantidadBase: number | string;
  precioUnitario: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
}

export interface SaleResponse {
  id: number;
  consecutivo: string;
  estado: string;
  fechaVenta: string;
  subtotal: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
  lineas: SaleLineResponse[];
}

export interface SaleSummary {
  id: number;
  sucursalId: number;
  cajaSesionId: number | null;
  consecutivo: string;
  tipoDocumento: string;
  estado: string;
  fechaVenta: string;
  nombreCliente: string | null;
  documentoCliente: string | null;
  subtotal: number | string;
  descuento: number | string;
  impuesto: number | string;
  total: number | string;
}

export interface CashSessionState {
  session: CashSession;
  companyId: number;
  warehouseId: number | null;
}

export interface CheckoutResult {
  sale: SaleResponse;
  documentType: 'POS' | 'FACTURA_ELECTRONICA';
  customerName: string;
  customerEmail: string | null;
  cashReceived: number | null;
  changeGiven: number;
  electronicDocument: ElectronicDocumentResponse | null;
  electronicWarning: string | null;
}
