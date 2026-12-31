export type PrioridadSugerido = 'CRITICO' | 'POR_AGOTAR' | 'OK' | 'SOBRESTOCK';
export type ConfianzaForecast = 'ALTA' | 'MEDIA' | 'BAJA' | 'SIN_HISTORIAL';
export type ClaseAbc = 'A' | 'B' | 'C';
export type TipoSugerido = 'MINIMO' | 'INTERMEDIO' | 'TOTAL';

export interface SugeridoCompraItem {
  productoId: number;
  sku: string;
  descripcion: string;
  bodegaId: number;
  bodegaNombre: string;
  proveedorId: number | null;
  proveedorNombre: string;
  presentacionId: number | null;
  presentacionNombre: string;
  factorABase: number;
  stockDisponible: number;
  stockEnTransito: number;
  stockEfectivo: number;
  stockMinimo: number;
  stockMaximo: number | null;
  puntoReorden: number;
  cantidadSeguridadConfig: number;
  stockSeguridadEstadistico: number;
  stockSeguridadAplicado: number;
  nivelServicioZAplicado: number;
  diasReposicion: number;
  mesesObservados: number;
  demandaDiariaPromedio: number;
  demandaMensualProyectada: number;
  demandaHorizonte: number;
  diasStock: number | null;
  cantidadSugeridaBase: number;
  cantidadSugeridaPresentacion: number;
  sugeridoMinimoPresentacion: number;
  sugeridoIntermedioPresentacion: number;
  sugeridoTotalPresentacion: number;
  costoMinimoEstimado: number;
  costoIntermedioEstimado: number;
  costoTotalEscenarioEstimado: number;
  costoReferenciaUnitario: number;
  costoTotalEstimado: number;
  valorVentaPeriodo: number;
  participacionVentaPct: number;
  claseAbc: ClaseAbc;
  mae: number | null;
  rmse: number | null;
  wape: number | null;
  confianza: ConfianzaForecast;
  prioridad: PrioridadSugerido;
  origenCalculo: string;
}

export interface SugeridoCompraProveedorResumen {
  proveedorId: number | null;
  proveedorNombre: string;
  itemsPorReponer: number;
  itemsCriticos: number;
  costoTotalEstimado: number;
}

export interface SugeridoCompraResponse {
  bodegaId: number;
  bodegaNombre: string;
  generadoEn: string;
  mesesHistorial: number;
  diasCobertura: number;
  nivelServicioZ: number;
  usarZPorAbc: boolean;
  tipoSugerido: TipoSugerido;
  totalEvaluados: number;
  totalCriticos: number;
  totalPorAgotar: number;
  totalSobrestock: number;
  totalOk: number;
  totalClaseA: number;
  totalClaseB: number;
  totalClaseC: number;
  inversionMinimaTotal: number;
  inversionIntermediaTotal: number;
  inversionEscenarioTotal: number;
  inversionEstimadaTotal: number;
  resumenPorProveedor: SugeridoCompraProveedorResumen[];
  items: SugeridoCompraItem[];
}

export interface CrearBorradoresSugeridoRequest {
  bodegaId: number;
  observacion?: string;
  lineas: {
    productoId: number;
    proveedorId: number;
    presentacionId: number | null;
    cantidadPresentacion: number;
    costoUnitarioPresentacion: number;
  }[];
}

export interface CrearBorradoresSugeridoResponse {
  totalBorradoresCreados: number;
  borradores: { id: number; numeroFactura: string }[];
}
