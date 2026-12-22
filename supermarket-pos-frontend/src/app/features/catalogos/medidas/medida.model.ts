export type TipoMedida = 'UNIDAD' | 'MASA' | 'VOLUMEN' | 'LONGITUD' | 'OTRA';

export const TIPO_MEDIDA_OPTIONS: ReadonlyArray<{ value: TipoMedida; label: string }> = [
  { value: 'UNIDAD', label: 'Unidad (UND, CJ, PQ)' },
  { value: 'MASA', label: 'Masa (kg, g, lb)' },
  { value: 'VOLUMEN', label: 'Volumen (L, ml)' },
  { value: 'LONGITUD', label: 'Longitud (m, cm)' },
  { value: 'OTRA', label: 'Otra' },
];

export interface Medida {
  id: number;
  descripcion: string;
  abreviatura: string;
  tipoMedida: TipoMedida | string;
  activo: boolean;
}

export interface MedidaRequest {
  descripcion: string;
  abreviatura: string;
  tipoMedida: TipoMedida | string;
  activo: boolean;
}
