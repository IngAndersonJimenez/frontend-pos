export interface NumeracionDocumento {
  id: number;
  sucursalId: number;
  sucursalCodigo: string;
  sucursalNombre: string;
  tipoDocumento: string;
  prefijo: string;
  numeroInicial: number;
  numeroFinal: number | null;
  consecutivoActual: number;
  proximoConsecutivo: number;
  disponibles: number | null;
  resolucion: string | null;
  fechaInicioVigencia: string | null;
  fechaFinVigencia: string | null;
  vigente: boolean;
  activo: boolean;
}

export interface NumeracionDocumentoRequest {
  sucursalId: number;
  tipoDocumento: string;
  prefijo: string;
  numeroInicial: number;
  numeroFinal: number | null;
  consecutivoActual: number | null;
  resolucion: string | null;
  fechaInicioVigencia: string | null;
  fechaFinVigencia: string | null;
  activo: boolean | null;
}

export const NUMERACION_DOCUMENT_TYPES = [
  { value: 'POS', label: 'Tirilla POS (POS)' },
  { value: 'FACTURA_ELECTRONICA', label: 'Factura Electrónica DIAN (FACTURA_ELECTRONICA)' },
  { value: 'NOTA_CREDITO', label: 'Nota Crédito (NOTA_CREDITO)' },
  { value: 'NOTA_DEBITO', label: 'Nota Débito (NOTA_DEBITO)' },
] as const;
