import { CartLine } from '../models/pos.models';

export interface LineTaxEstimate {
  taxTotal: number;
  incrementalTax: number;
  lineTotal: number;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Estima impuestos y total de una línea de carrito siguiendo la misma regla
 * de `CalculadorImpuestos` en el backend (PORCENTAJE en escala 0..100 y
 * VALOR_FIJO, soportando impuestos incluidos y no incluidos en el precio).
 */
export function estimateCartLine(line: CartLine): LineTaxEstimate {
  const factor = Math.max(0.000001, Number(line.presentationFactor ?? 1));
  const volDiscPct = Math.min(99.99, Math.max(0, Number(line.presentationDiscountPct ?? 0)));
  const qty = Math.max(0, Number(line.quantity || 0)) * factor;
  const grossRaw = roundMoney(Math.max(0, Number(line.product.precioVenta || 0) * qty));
  const gross = volDiscPct > 0 ? roundMoney(grossRaw * (1 - volDiscPct / 100)) : grossRaw;
  const discount = Math.min(gross, Math.max(0, Number(line.discount || 0)));
  const base = Math.max(0, roundMoney(gross - discount));

  const activeTaxes = (line.product.impuestos ?? []).filter((tax) => tax.activo);
  if (!activeTaxes.length) {
    return { taxTotal: 0, incrementalTax: 0, lineTotal: base };
  }

  let includedFixed = 0;
  let includedPercentRateSum = 0;

  for (const tax of activeTaxes) {
    if (!tax.incluidoEnPrecio) continue;
    const isFixed = isFixedTax(tax);
    if (isFixed) {
      const unitValue = Number(tax.valorEspecifico ?? tax.porcentaje ?? 0);
      includedFixed += roundMoney(Math.max(0, unitValue) * qty);
    } else {
      includedPercentRateSum += Math.max(0, Number(tax.porcentaje ?? 0));
    }
  }

  const netBaseForIncludedPercent = Math.max(0, base - includedFixed);
  const includedDenom = 100 + includedPercentRateSum;

  let taxTotal = 0;
  let incrementalTax = 0;

  for (const tax of activeTaxes) {
    const isFixed = isFixedTax(tax);
    let taxValue = 0;

    if (isFixed) {
      const unitValue = Number(tax.valorEspecifico ?? tax.porcentaje ?? 0);
      taxValue = roundMoney(Math.max(0, unitValue) * qty);
      if (!tax.incluidoEnPrecio) {
        incrementalTax += taxValue;
      }
    } else {
      const rate = Math.max(0, Number(tax.porcentaje ?? 0));
      if (tax.incluidoEnPrecio) {
        taxValue = includedDenom === 0 ? 0 : roundMoney((netBaseForIncludedPercent * rate) / includedDenom);
      } else {
        taxValue = roundMoney((netBaseForIncludedPercent * rate) / 100);
        incrementalTax += taxValue;
      }
    }

    taxTotal += taxValue;
  }

  taxTotal = roundMoney(taxTotal);
  incrementalTax = roundMoney(incrementalTax);
  return {
    taxTotal,
    incrementalTax,
    lineTotal: roundMoney(base + incrementalTax),
  };
}

function isFixedTax(tax: { tipo?: string | null; porcentaje?: number | string | null; valorEspecifico: number | string | null }): boolean {
  if (tax.tipo) {
    return tax.tipo.toUpperCase() === 'VALOR_FIJO';
  }
  return tax.porcentaje == null && tax.valorEspecifico != null;
}
