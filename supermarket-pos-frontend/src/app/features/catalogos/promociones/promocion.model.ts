export type TipoPromocion = 'PORCENTAJE' | 'VALOR_FIJO' | 'PRECIO_ESPECIAL' | 'CANTIDAD_X_PRECIO';
export type EstadoPromocion = 'BORRADOR' | 'ACTIVA' | 'FINALIZADA' | 'CANCELADA';
export type EstadoPromocionFilter = 'TODAS' | EstadoPromocion;

export interface PromocionProductoResumen {
  id: number;
  sku: string;
  descripcion: string;
}

export interface Promocion {
  id: number;
  empresaId: number;
  nombre: string;
  descripcion: string | null;
  tipo: TipoPromocion | string;
  valor: number;
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoPromocion | string;
  vigente: boolean;
  productoIds: number[];
  productos: PromocionProductoResumen[];
}

export interface PromocionRequest {
  empresaId: number | null;
  nombre: string;
  descripcion: string | null;
  tipo: TipoPromocion;
  valor: number;
  fechaInicio: string;
  fechaFin: string;
  productoIds: number[];
}

export const PROMOCION_TYPES: { value: TipoPromocion; label: string; valueLabel: string; hint: string }[] = [
  {
    value: 'PORCENTAJE',
    label: 'Porcentaje de descuento (%)',
    valueLabel: 'Porcentaje (%) *',
    hint: 'Ej. 15 descuenta el 15% sobre el valor de la línea (máximo 100%).',
  },
  {
    value: 'VALOR_FIJO',
    label: 'Descuento fijo por unidad (COP)',
    valueLabel: 'Descuento por unidad (COP) *',
    hint: 'Ej. 500 descuenta $500 por cada unidad vendida del producto.',
  },
  {
    value: 'PRECIO_ESPECIAL',
    label: 'Precio especial de oferta (COP)',
    valueLabel: 'Precio de oferta (COP) *',
    hint: 'Ej. 3900 fija el precio promocional en $3.900 si es menor al precio normal.',
  },
  {
    value: 'CANTIDAD_X_PRECIO',
    label: 'Cantidad por precio (ej. 2x1, 3x2)',
    valueLabel: 'Cada N unidades, 1 es gratis *',
    hint: 'Ej. 2 equivale a 2x1 (lleva 2, paga 1); 3 equivale a 3x2 (lleva 3, paga 2).',
  },
];
