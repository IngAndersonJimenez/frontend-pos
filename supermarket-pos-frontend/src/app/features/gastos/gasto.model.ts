export type OrigenFondosGasto = 'EXTERNO' | 'CAJA_SESION';
export type EstadoGasto = 'REGISTRADO' | 'ANULADO';
export type EstadoGastoFilter = 'TODOS' | EstadoGasto;

export interface CategoriaGasto {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  creadoEn: string;
}

export interface CategoriaGastoRequest {
  codigo: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean | null;
}

export interface Gasto {
  id: number;
  empresaId: number;
  sucursalId: number;
  sucursalNombre: string;
  categoriaGastoId: number;
  categoriaCodigo: string;
  categoriaNombre: string;
  medioPagoId: number;
  medioPagoDescripcion: string;
  proveedorId: number | null;
  proveedorNombre: string | null;
  cajaSesionId: number | null;
  cajaSesionEstado: string | null;
  cajaMovimientoId: number | null;
  fechaGasto: string;
  concepto: string;
  beneficiario: string | null;
  numeroSoporte: string | null;
  monto: number;
  origenFondos: OrigenFondosGasto;
  estado: EstadoGasto;
  observacion: string | null;
  motivoAnulacion: string | null;
  usuarioId: number | null;
  usuarioNombre: string | null;
  creadoEn: string;
  actualizadoEn: string | null;
  anuladoEn: string | null;
}

export interface GastoRequest {
  sucursalId: number;
  categoriaGastoId: number;
  medioPagoId: number;
  proveedorId: number | null;
  fechaGasto: string;
  concepto: string;
  beneficiario: string | null;
  numeroSoporte: string | null;
  monto: number;
  origenFondos: OrigenFondosGasto;
  cajaSesionId: number | null;
  observacion: string | null;
}

export interface GastoPorCategoria {
  categoriaId: number;
  categoriaNombre: string;
  cantidad: number;
  total: number;
  porcentaje: number;
}

export interface GastoResumen {
  totalRegistrado: number;
  cantidadRegistrada: number;
  promedioPorGasto: number;
  porCategoria: GastoPorCategoria[];
}

export interface GastoFilterParams {
  sucursalId?: number | null;
  categoriaId?: number | null;
  medioPagoId?: number | null;
  estado?: EstadoGastoFilter;
  q?: string;
  desde?: string;
  hasta?: string;
  page?: number;
  size?: number;
}
