import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  computed,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MarginTaxInput,
  RoundingStep,
  analyzeCurrentPrice,
  calculatePriceFromMargin,
} from './price-margin.utils';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  selector: 'app-price-margin-assistant',
  styleUrl: './price-margin-assistant.scss',
  templateUrl: './price-margin-assistant.html',
})
export class PriceMarginAssistant implements OnChanges {
  @Input() cost: number | null = null;
  @Input() sellingPrice: number | null = null;
  @Input() taxes: MarginTaxInput[] = [];
  @Input() costLabel = 'Costo sin IVA';
  @Output() readonly applyPrice = new EventEmitter<number>();

  protected readonly quickMargins = [15, 20, 25, 30, 35];
  protected readonly roundingOptions: ReadonlyArray<{ value: RoundingStep; label: string }> = [
    { value: 0, label: 'Exacto' },
    { value: 50, label: 'Redondear $50' },
    { value: 100, label: 'Redondear $100' },
    { value: 500, label: 'Redondear $500' },
  ];

  protected readonly open = signal(false);
  protected readonly targetMargin = signal<number | null>(20);
  protected readonly roundingStep = signal<RoundingStep>(0);

  private readonly costSignal = signal<number | null>(null);
  private readonly priceSignal = signal<number | null>(null);
  private readonly taxesSignal = signal<MarginTaxInput[]>([]);

  protected readonly hasValidCost = computed(() => {
    const c = Number(this.costSignal());
    return Number.isFinite(c) && c > 0;
  });

  protected readonly hasActiveTaxes = computed(() =>
    this.taxesSignal().some((t) => t.activo),
  );

  protected readonly hasIncludedTaxes = computed(() =>
    this.taxesSignal().some((t) => t.activo && t.incluidoEnPrecio),
  );

  protected readonly currentAnalysis = computed(() => {
    const price = this.priceSignal();
    if (price === null || price === undefined || (price as unknown) === '') return null;
    return analyzeCurrentPrice(this.costSignal(), price, this.taxesSignal());
  });

  protected readonly suggestion = computed(() =>
    calculatePriceFromMargin(
      this.costSignal(),
      this.targetMargin(),
      this.taxesSignal(),
      this.roundingStep(),
    ),
  );

  protected readonly marginOutOfRange = computed(() => {
    const m = this.targetMargin();
    if (m === null || (m as unknown) === '') return false;
    const n = Number(m);
    return !Number.isFinite(n) || n < 0 || n >= 100;
  });

  ngOnChanges(): void {
    this.costSignal.set(this.cost);
    this.priceSignal.set(this.sellingPrice);
    this.taxesSignal.set(this.taxes ?? []);
  }

  protected toggleOpen(): void {
    this.open.update((v) => !v);
  }

  protected selectQuickMargin(margin: number): void {
    this.targetMargin.set(margin);
  }

  protected onTargetMarginChange(value: number | string | null): void {
    if (value === null || value === '') {
      this.targetMargin.set(null);
      return;
    }
    this.targetMargin.set(Number(value));
  }

  protected applySuggestedPrice(): void {
    const result = this.suggestion();
    if (!result) return;
    this.applyPrice.emit(result.suggestedPrice);
  }

  protected money(value: number | null | undefined): string {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  }

  protected percent(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    return `${value.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }

  protected decimal(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    return value.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
}
