import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PriceMarginAssistant } from './price-margin-assistant';
import {
  MarginTaxInput,
  analyzeCurrentPrice,
  calculatePriceFromMargin,
  calculateTaxRowAmount,
} from './price-margin.utils';
import { ProductoForm } from './producto-form';

describe('price-margin.utils', () => {
  it('matches the Excel gross-margin formula: 128000 / (1 - 0.16) = 152380.95', () => {
    const res = calculatePriceFromMargin(128000, 16, [], 0);
    expect(res).not.toBeNull();
    expect(res!.marginDecimal).toBeCloseTo(0.16, 4);
    expect(res!.baseRatio).toBeCloseTo(0.84, 4);
    expect(res!.netBase).toBe(152380.95);
    expect(res!.suggestedPrice).toBe(152380.95);
    expect(res!.effectiveProfit).toBe(24380.95);
    expect(res!.effectiveMarginPercent).toBe(16);
  });

  it('rounds suggested price up to Colombian commercial steps ($50, $100, $500)', () => {
    const r100 = calculatePriceFromMargin(128000, 16, [], 100);
    expect(r100!.suggestedPrice).toBe(152400);
    expect(r100!.effectiveProfit).toBe(24400);
    expect(r100!.effectiveMarginPercent).toBe(16.01);

    const r500 = calculatePriceFromMargin(128000, 16, [], 500);
    expect(r500!.suggestedPrice).toBe(152500);
    expect(r500!.effectiveProfit).toBe(24500);
  });

  it('handles IVA 19% excluded (adds PVP preview) and included (preserves net 16% margin)', () => {
    const ivaExcluded: MarginTaxInput = {
      porcentaje: 19,
      tipo: 'PORCENTAJE',
      valorEspecifico: null,
      incluidoEnPrecio: false,
      activo: true,
    };
    const resExcl = calculatePriceFromMargin(128000, 16, [ivaExcluded], 0)!;
    expect(resExcl.suggestedPrice).toBe(152380.95);
    expect(resExcl.additionalTaxAmount).toBe(28952.38);
    expect(resExcl.finalShelfPrice).toBe(181333.33);
    expect(resExcl.effectiveMarginPercent).toBe(16);

    const ivaIncluded: MarginTaxInput = {
      ...ivaExcluded,
      incluidoEnPrecio: true,
    };
    const resIncl = calculatePriceFromMargin(128000, 16, [ivaIncluded], 0)!;
    expect(resIncl.suggestedPrice).toBe(181333.33);
    expect(resIncl.finalShelfPrice).toBe(181333.33);
    expect(resIncl.includedTaxAmount).toBe(28952.38);
    expect(resIncl.effectiveProfit).toBe(24380.95);
    expect(resIncl.effectiveMarginPercent).toBe(16);
  });

  it('flags selling at a loss and low margins in reverse price analysis', () => {
    const loss = analyzeCurrentPrice(128000, 120000, []);
    expect(loss.status).toBe('loss');
    expect(loss.profit).toBe(-8000);

    const low = analyzeCurrentPrice(10000, 10300, []);
    expect(low.status).toBe('low');
    expect(low.marginPercent).toBe(2.91);

    const healthy = analyzeCurrentPrice(128000, 160000, []);
    expect(healthy.status).toBe('healthy');
    expect(healthy.marginPercent).toBe(20);
  });

  it('returns null when margin is >= 100% or cost <= 0', () => {
    expect(calculatePriceFromMargin(0, 20)).toBeNull();
    expect(calculatePriceFromMargin(10000, 100)).toBeNull();
    expect(calculatePriceFromMargin(10000, -5)).toBeNull();
  });

  it('computes per-row tax amount from selling price for excluded, included, and fixed taxes', () => {
    const ivaExcl: MarginTaxInput = {
      porcentaje: 19,
      tipo: 'PORCENTAJE',
      valorEspecifico: null,
      incluidoEnPrecio: false,
      activo: true,
    };
    expect(calculateTaxRowAmount(ivaExcl, [ivaExcl], 10000)).toBe(1900);
    expect(calculateTaxRowAmount(ivaExcl, [ivaExcl], null)).toBeNull();

    const ivaIncl: MarginTaxInput = { ...ivaExcl, incluidoEnPrecio: true };
    expect(calculateTaxRowAmount(ivaIncl, [ivaIncl], 11900)).toBe(1900);

    const ibua: MarginTaxInput = {
      porcentaje: 40,
      tipo: 'VALOR_FIJO',
      valorEspecifico: 200,
      incluidoEnPrecio: false,
      activo: true,
    };
    expect(calculateTaxRowAmount(ibua, [ibua], 5000)).toBe(200);
  });
});

describe('ProductoForm tax auto-calculation', () => {
  it('displays read-only calculated value for percentage tax and keeps valorEspecifico null on submit', async () => {
    await TestBed.configureTestingModule({
      imports: [ProductoForm],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProductoForm);
    fixture.componentInstance.medidas = [
      { id: 1, descripcion: 'Unidad', abreviatura: 'UND', tipoMedida: 'UNIDAD', activo: true },
    ];
    fixture.componentInstance.impuestos = [
      { id: 10, codigo: 'IVA19', descripcion: 'IVA 19%', porcentaje: 19, tipo: 'PORCENTAJE', activo: true },
      { id: 20, codigo: 'IBUA40', descripcion: 'IBUA 40', porcentaje: 40, tipo: 'VALOR_FIJO', activo: true },
    ];

    const comp = fixture.componentInstance as unknown as {
      sku: string;
      descripcion: string;
      medidaInventarioId: number | null;
      precioVenta: number | null;
      addTax(): void;
      taxes(): Array<{ uid: number; impuestoId: number; valorEspecifico: number | null; incluidoEnPrecio: boolean; activo: boolean }>;
      computedTaxDisplay(row: { uid: number; impuestoId: number; valorEspecifico: number | null; incluidoEnPrecio: boolean; activo: boolean }): string;
      submit(): void;
    };
    comp.sku = 'SKU-IVA';
    comp.descripcion = 'Producto con IVA';
    comp.medidaInventarioId = 1;
    comp.precioVenta = 10000;
    comp.addTax();
    fixture.detectChanges();

    const row = comp.taxes()[0];
    expect(comp.computedTaxDisplay(row)).toContain('1.900');

    const readonlyInput = fixture.nativeElement.querySelector('input.tax-computed') as HTMLInputElement | null;
    expect(readonlyInput).not.toBeNull();
    expect(readonlyInput?.readOnly).toBe(true);
    expect(readonlyInput?.value).toContain('1.900');

    let emittedValorEspecifico: number | null | undefined = 999;
    fixture.componentInstance.saved.subscribe((req) => {
      emittedValorEspecifico = req.impuestos[0]?.valorEspecifico;
    });

    const submitBtn = fixture.nativeElement.querySelector('app-form-actions button.button--primary') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(false);
    submitBtn.click();
    expect(emittedValorEspecifico).toBeNull();
  });

  it('disables submit button and lists missing fields until required fields are filled', async () => {
    await TestBed.configureTestingModule({
      imports: [ProductoForm],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProductoForm);
    fixture.componentRef.setInput('medidas', [
      { id: 1, descripcion: 'Unidad', abreviatura: 'UND', tipoMedida: 'UNIDAD', activo: true },
    ]);
    await fixture.whenStable();

    const submitBtn = fixture.nativeElement.querySelector('app-form-actions button.button--primary') as HTMLButtonElement;
    const missingBanner = fixture.nativeElement.querySelector('.form-missing') as HTMLElement | null;
    expect(submitBtn.disabled).toBe(true);
    expect(missingBanner?.textContent).toContain('SKU');
    expect(missingBanner?.textContent).toContain('Descripción');

    const skuInput = fixture.nativeElement.querySelector('input[name="sku"]') as HTMLInputElement;
    const descInput = fixture.nativeElement.querySelector('input[name="descripcion"]') as HTMLInputElement;
    const medidaSelect = fixture.nativeElement.querySelector('select[name="medidaInventarioId"]') as HTMLSelectElement;

    skuInput.value = 'LECHE-01';
    skuInput.dispatchEvent(new Event('input'));
    descInput.value = 'Leche entera Alquería';
    descInput.dispatchEvent(new Event('input'));
    medidaSelect.value = medidaSelect.options[1].value;
    medidaSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.form-missing')).toBeNull();
    expect(submitBtn.disabled).toBe(false);
  });
});

describe('PriceMarginAssistant component', () => {
  it('opens calculator, computes suggested price and emits applyPrice', async () => {
    await TestBed.configureTestingModule({
      imports: [PriceMarginAssistant],
    }).compileComponents();

    const fixture = TestBed.createComponent(PriceMarginAssistant);
    fixture.componentRef.setInput('cost', 128000);
    fixture.componentRef.setInput('sellingPrice', 120000);
    fixture.componentRef.setInput('taxes', []);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Venta a pérdida');

    let applied: number | undefined;
    fixture.componentInstance.applyPrice.subscribe((val) => (applied = val));

    const comp = fixture.componentInstance as unknown as {
      toggleOpen(): void;
      onTargetMarginChange(v: number): void;
      applySuggestedPrice(): void;
    };
    comp.toggleOpen();
    comp.onTargetMarginChange(16);
    fixture.detectChanges();

    const expandedText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(expandedText).toContain('0,84');

    comp.applySuggestedPrice();
    expect(applied).toBe(152380.95);
  });
});
