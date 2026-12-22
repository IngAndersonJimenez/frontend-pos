export type RoundingStep = 0 | 50 | 100 | 500;

export interface MarginTaxInput {
  porcentaje: number;
  tipo: 'PORCENTAJE' | 'VALOR_FIJO' | string;
  valorEspecifico: number | null;
  incluidoEnPrecio: boolean;
  activo: boolean;
}

export interface SuggestedPriceResult {
  marginDecimal: number;
  baseRatio: number;
  netBase: number;
  exactSuggestedPrice: number;
  suggestedPrice: number;
  finalShelfPrice: number;
  includedTaxAmount: number;
  additionalTaxAmount: number;
  effectiveProfit: number;
  effectiveMarginPercent: number;
}

export interface CurrentPriceAnalysis {
  netRevenue: number;
  finalShelfPrice: number;
  includedTaxAmount: number;
  additionalTaxAmount: number;
  profit: number;
  marginPercent: number | null;
  status: 'none' | 'loss' | 'low' | 'healthy';
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isFixedTax(tax: MarginTaxInput): boolean {
  return (tax.tipo || '').toUpperCase() === 'VALOR_FIJO';
}

interface TaxTotals {
  includedPercentRate: number;
  includedFixed: number;
  additionalPercentRate: number;
  additionalFixed: number;
}

function summarizeTaxes(taxes: MarginTaxInput[]): TaxTotals {
  let includedPercentRate = 0;
  let includedFixed = 0;
  let additionalPercentRate = 0;
  let additionalFixed = 0;

  for (const tax of taxes) {
    if (!tax.activo) continue;
    if (isFixedTax(tax)) {
      const fixedVal = Math.max(0, Number(tax.valorEspecifico ?? tax.porcentaje ?? 0));
      if (tax.incluidoEnPrecio) {
        includedFixed += fixedVal;
      } else {
        additionalFixed += fixedVal;
      }
    } else {
      const rate = Math.max(0, Number(tax.porcentaje ?? 0));
      if (tax.incluidoEnPrecio) {
        includedPercentRate += rate;
      } else {
        additionalPercentRate += rate;
      }
    }
  }

  return {
    includedPercentRate,
    includedFixed: roundMoney(includedFixed),
    additionalPercentRate,
    additionalFixed: roundMoney(additionalFixed),
  };
}

export function roundUpToStep(value: number, step: RoundingStep): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (step <= 0) return roundMoney(value);
  return Math.ceil((value - 1e-9) / step) * step;
}

/**
 * Calcula el precio de venta sugerido a partir de un costo neto (sin IVA)
 * usando la fórmula de margen bruto sobre venta: PrecioNeto = Costo / (1 - Margen).
 *
 * - Si el producto tiene impuestos con `incluidoEnPrecio = true`, el precio sugerido
 *   se escala para que la base neta después de descontar el impuesto incluido
 *   conserve exactamente el margen deseado.
 * - Si los impuestos no están incluidos (`incluidoEnPrecio = false`), el precio sugerido
 *   corresponde a la base neta y se entrega también `finalShelfPrice` (PVP en caja).
 */
export function calculatePriceFromMargin(
  cost: number | null | undefined,
  marginPercent: number | null | undefined,
  taxes: MarginTaxInput[] = [],
  roundingStep: RoundingStep = 0,
): SuggestedPriceResult | null {
  const numericCost = Number(cost);
  const numericMargin = Number(marginPercent);
  if (!Number.isFinite(numericCost) || numericCost <= 0) return null;
  if (!Number.isFinite(numericMargin) || numericMargin < 0 || numericMargin >= 100) return null;

  const marginDecimal = numericMargin / 100;
  const baseRatio = 1 - marginDecimal;
  const exactNetBase = numericCost / baseRatio;

  const taxInfo = summarizeTaxes(taxes);
  const exactSuggestedPrice = roundMoney(
    exactNetBase * (1 + taxInfo.includedPercentRate / 100) + taxInfo.includedFixed,
  );
  const suggestedPrice = roundUpToStep(exactSuggestedPrice, roundingStep);

  const analysis = analyzeCurrentPrice(numericCost, suggestedPrice, taxes);

  return {
    marginDecimal,
    baseRatio,
    netBase: roundMoney(exactNetBase),
    exactSuggestedPrice,
    suggestedPrice,
    finalShelfPrice: analysis.finalShelfPrice,
    includedTaxAmount: analysis.includedTaxAmount,
    additionalTaxAmount: analysis.additionalTaxAmount,
    effectiveProfit: analysis.profit,
    effectiveMarginPercent: analysis.marginPercent ?? 0,
  };
}

/**
 * Analiza en sentido inverso el margen real y la utilidad neta de un precio de venta
 * ingresado frente al costo neto (sin IVA) y los impuestos activos del producto.
 */
export function analyzeCurrentPrice(
  cost: number | null | undefined,
  sellingPrice: number | null | undefined,
  taxes: MarginTaxInput[] = [],
): CurrentPriceAnalysis {
  const numericCost = Number(cost);
  const numericPrice = Number(sellingPrice);
  if (!Number.isFinite(numericPrice) || numericPrice < 0) {
    return {
      netRevenue: 0,
      finalShelfPrice: 0,
      includedTaxAmount: 0,
      additionalTaxAmount: 0,
      profit: 0,
      marginPercent: null,
      status: 'none',
    };
  }

  const taxInfo = summarizeTaxes(taxes);
  const netAfterFixed = Math.max(0, numericPrice - taxInfo.includedFixed);
  const denom = 100 + taxInfo.includedPercentRate;
  const includedPercentTax =
    denom === 0 ? 0 : roundMoney((netAfterFixed * taxInfo.includedPercentRate) / denom);
  const includedTaxAmount = roundMoney(includedPercentTax + Math.min(numericPrice, taxInfo.includedFixed));
  const netRevenue = roundMoney(Math.max(0, numericPrice - includedTaxAmount));

  const additionalPercentTax = roundMoney((netRevenue * taxInfo.additionalPercentRate) / 100);
  const additionalTaxAmount = roundMoney(additionalPercentTax + taxInfo.additionalFixed);
  const finalShelfPrice = roundMoney(numericPrice + additionalTaxAmount);

  if (!Number.isFinite(numericCost) || numericCost <= 0) {
    return {
      netRevenue,
      finalShelfPrice,
      includedTaxAmount,
      additionalTaxAmount,
      profit: 0,
      marginPercent: null,
      status: 'none',
    };
  }

  const profit = roundMoney(netRevenue - numericCost);
  const marginPercent = netRevenue > 0 ? roundMoney((profit / netRevenue) * 100) : -100;
  const status: CurrentPriceAnalysis['status'] =
    profit <= 0 ? 'loss' : marginPercent < 5 ? 'low' : 'healthy';

  return {
    netRevenue,
    finalShelfPrice,
    includedTaxAmount,
    additionalTaxAmount,
    profit,
    marginPercent,
    status,
  };
}

/**
 * Calcula el valor en pesos de un impuesto específico sobre 1 unidad al `sellingPrice`
 * siguiendo exactamente la misma fórmula de `CalculadorImpuestos` en el backend.
 */
export function calculateTaxRowAmount(
  tax: MarginTaxInput,
  allTaxes: MarginTaxInput[],
  sellingPrice: number | null | undefined,
): number | null {
  if (isFixedTax(tax)) {
    const fixed = Number(tax.valorEspecifico ?? tax.porcentaje ?? 0);
    return Number.isFinite(fixed) && fixed >= 0 ? roundMoney(fixed) : 0;
  }

  const price = Number(sellingPrice);
  if (sellingPrice === null || sellingPrice === undefined || !Number.isFinite(price) || price < 0) {
    return null;
  }

  const rate = Math.max(0, Number(tax.porcentaje ?? 0));
  const summary = summarizeTaxes(allTaxes);
  const netBaseForIncludedPercent = Math.max(0, price - summary.includedFixed);

  if (tax.incluidoEnPrecio) {
    const denom = 100 + summary.includedPercentRate;
    return denom === 0 ? 0 : roundMoney((netBaseForIncludedPercent * rate) / denom);
  }

  return roundMoney((netBaseForIncludedPercent * rate) / 100);
}
