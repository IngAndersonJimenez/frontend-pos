import { CartLine } from '../models/pos.models';
import { estimateCartLine } from './tax-estimate';

function makeLine(overrides: Partial<CartLine> & { impuestos?: CartLine['product']['impuestos'] }): CartLine {
  return {
    product: {
      id: 1,
      sku: 'SKU-1',
      descripcion: 'Producto prueba',
      nombreFactura: null,
      precioVenta: 10000,
      permiteFraccion: false,
      activo: true,
      impuestos: overrides.impuestos ?? [],
    },
    quantity: overrides.quantity ?? 1,
    discount: overrides.discount ?? 0,
  };
}

describe('estimateCartLine', () => {
  it('calculates IVA 19% not included in price after discount', () => {
    const line = makeLine({
      quantity: 2,
      discount: 2000,
      impuestos: [
        { impuestoId: 1, codigo: 'IVA19', porcentaje: 19, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: false, activo: true },
      ],
    });
    // gross = 20000, discount = 2000, base = 18000, IVA 19% = 3420, total = 21420
    expect(estimateCartLine(line)).toEqual({ taxTotal: 3420, incrementalTax: 3420, lineTotal: 21420 });
  });

  it('extracts IVA 19% included in price without adding it twice to total', () => {
    const line = makeLine({
      impuestos: [
        { impuestoId: 1, codigo: 'IVA19', porcentaje: 19, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: true, activo: true },
      ],
    });
    line.product.precioVenta = 11900;
    expect(estimateCartLine(line)).toEqual({ taxTotal: 1900, incrementalTax: 0, lineTotal: 11900 });
  });

  it('handles IVA 5%, IVA 0% exento, and IVA excluido accurately', () => {
    const line5 = makeLine({
      impuestos: [
        { impuestoId: 2, codigo: 'IVA5', porcentaje: 5, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: false, activo: true },
      ],
    });
    expect(estimateCartLine(line5)).toEqual({ taxTotal: 500, incrementalTax: 500, lineTotal: 10500 });

    const line0 = makeLine({
      impuestos: [
        { impuestoId: 3, codigo: 'IVA0', porcentaje: 0, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: false, activo: true },
      ],
    });
    expect(estimateCartLine(line0)).toEqual({ taxTotal: 0, incrementalTax: 0, lineTotal: 10000 });
  });

  it('handles multiple included percentage taxes on common net base', () => {
    const line = makeLine({
      impuestos: [
        { impuestoId: 1, codigo: 'IVA19', porcentaje: 19, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: true, activo: true },
        { impuestoId: 5, codigo: 'ICUI10', porcentaje: 10, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: true, activo: true },
      ],
    });
    line.product.precioVenta = 12900;
    expect(estimateCartLine(line)).toEqual({ taxTotal: 2900, incrementalTax: 0, lineTotal: 12900 });
  });

  it('handles fixed value tax (VALOR_FIJO) excluded and included', () => {
    const lineExcluded = makeLine({
      quantity: 3,
      impuestos: [
        { impuestoId: 6, codigo: 'BOLSA', porcentaje: 100, tipo: 'VALOR_FIJO', valorEspecifico: 150, incluidoEnPrecio: false, activo: true },
      ],
    });
    expect(estimateCartLine(lineExcluded)).toEqual({ taxTotal: 450, incrementalTax: 450, lineTotal: 30450 });

    const lineIncluded = makeLine({
      quantity: 2,
      impuestos: [
        { impuestoId: 6, codigo: 'IBUA', porcentaje: 200, tipo: 'VALOR_FIJO', valorEspecifico: null, incluidoEnPrecio: true, activo: true },
      ],
    });
    expect(estimateCartLine(lineIncluded)).toEqual({ taxTotal: 400, incrementalTax: 0, lineTotal: 20000 });
  });

  it('handles 2026 healthy taxes ICUI20 and IBUA68 combined with IVA19 without tax-on-tax', () => {
    // ICUI 20% + IVA 19% not included on $10.000
    const snack = makeLine({
      impuestos: [
        { impuestoId: 2, codigo: 'IVA19', porcentaje: 19, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: false, activo: true },
        { impuestoId: 6, codigo: 'ICUI20', porcentaje: 20, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: false, activo: true },
      ],
    });
    expect(estimateCartLine(snack)).toEqual({ taxTotal: 3900, incrementalTax: 3900, lineTotal: 13900 });

    // 600ml sugary drink: IBUA68 ($408/bottle) included + IVA19 included in $3.978
    const drinkBothIncluded = makeLine({
      impuestos: [
        { impuestoId: 2, codigo: 'IVA19', porcentaje: 19, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: true, activo: true },
        { impuestoId: 9, codigo: 'IBUA68', porcentaje: 68, tipo: 'VALOR_FIJO', valorEspecifico: 408, incluidoEnPrecio: true, activo: true },
      ],
    });
    drinkBothIncluded.product.precioVenta = 3978;
    expect(estimateCartLine(drinkBothIncluded)).toEqual({ taxTotal: 978, incrementalTax: 0, lineTotal: 3978 });

    // 600ml sugary drink: IBUA68 ($408) included in $3.408 + IVA19 not included -> IVA only on $3.000 ($570)
    const drinkMixed = makeLine({
      impuestos: [
        { impuestoId: 2, codigo: 'IVA19', porcentaje: 19, tipo: 'PORCENTAJE', valorEspecifico: null, incluidoEnPrecio: false, activo: true },
        { impuestoId: 9, codigo: 'IBUA68', porcentaje: 68, tipo: 'VALOR_FIJO', valorEspecifico: 408, incluidoEnPrecio: true, activo: true },
      ],
    });
    drinkMixed.product.precioVenta = 3408;
    expect(estimateCartLine(drinkMixed)).toEqual({ taxTotal: 978, incrementalTax: 570, lineTotal: 3978 });
  });
});
