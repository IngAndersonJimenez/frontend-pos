import { ChangeDetectorRef, Component, DestroyRef, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, Subject, switchMap } from 'rxjs';
import { PosApi } from '../../services/pos-api';
import { ProductSuggestion } from '../../models/pos.models';

@Component({
  selector: 'app-barcode-reader',
  imports: [FormsModule],
  template: `
    <div class="scan">
      <form class="scan-field scan-field--primary" (ngSubmit)="submitCode()">
        <label for="barcode">
          <span>Código de barras o SKU</span>
          <span class="scan-hint">Enter para agregar</span>
        </label>
        <input #codeInput id="barcode" name="barcode" [(ngModel)]="code" autocomplete="off" autocapitalize="off"
          placeholder="Escanea o escribe un código" [disabled]="disabled" (keydown.escape)="clearCode()" />
      </form>
      <form class="scan-field" (ngSubmit)="submitName()">
        <label for="product-name">Nombre del producto</label>
        <input #nameInput id="product-name" name="productName" [(ngModel)]="name" (ngModelChange)="onNameInput()" autocomplete="off" autocapitalize="off"
          placeholder="Escribe el nombre y presiona Enter" [disabled]="disabled" (focus)="nameFocused = true" (keydown)="onNameKeydown($event)" />
        @if (nameFocused && name.length >= 4) {
          <div class="suggestions" role="listbox" aria-label="Productos coincidentes">
            @if (suggestionsLoading) { <p class="suggestion-state">Buscando productos…</p> }
            @if (!suggestionsLoading && suggestionError) { <p class="suggestion-state suggestion-state--error">{{ suggestionError }}</p> }
            @if (!suggestionsLoading && !suggestionError && suggestions.length === 0) { <p class="suggestion-state">No se encontraron productos.</p> }
            @for (suggestion of suggestions; track suggestion.id; let index = $index) {
              <button type="button" class="suggestion" [class.suggestion--active]="index === activeSuggestion"
                role="option" [attr.aria-selected]="index === activeSuggestion" (mousedown)="$event.preventDefault()" (click)="selectSuggestion(suggestion)">
                <span class="suggestion__name">{{ suggestion.nombreFactura || suggestion.descripcion }}</span>
                <span class="suggestion__meta">{{ suggestion.sku }}{{ suggestion.codigoBarras ? ' · ' + suggestion.codigoBarras : '' }}</span>
                @if (suggestion.precioVenta !== null) { <strong class="suggestion__price">{{ money(suggestion.precioVenta) }}</strong> }
              </button>
            }
          </div>
        }
      </form>
    </div>
  `,
  styles: [`
    :host { display:block; }
    .scan { display:grid; grid-template-columns:minmax(0,1.35fr) minmax(0,1fr); gap:.65rem .9rem; align-items:end; }
    .scan-field { position:relative; display:grid; gap:.32rem; }
    label { display:flex; align-items:center; justify-content:space-between; gap:.5rem; color:var(--color-brand-900,#17324d); font-size:.76rem; font-weight:700; }
    .scan-hint { color:var(--color-primary,#0f766e); font-size:.7rem; font-weight:600; }
    input { width:100%; min-width:0; height:2.85rem; padding:0 .9rem; border:1px solid var(--color-border-strong,#cbd5e1); border-radius:var(--radius-control,.65rem); background:#f8fafc; color:var(--color-text-primary,#172b4d); font-size:.95rem; outline:none; transition:border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease; }
    input:focus { border-color:var(--color-primary,#0f766e); background:#fff; box-shadow:0 0 0 3px rgb(15 118 110 / 14%); }
    .scan-field--primary input { border:2px solid var(--color-primary,#0f766e); background:#fff; box-shadow:0 0 0 3px rgb(15 118 110 / 8%); }
    .suggestions { position:absolute; z-index:10; top:100%; right:0; left:0; overflow:hidden; margin-top:.25rem; border:1px solid var(--color-border-strong); border-radius:.6rem; background:var(--color-surface); box-shadow:0 12px 24px rgb(23 50 77 / 14%); }
    .suggestion { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.15rem .6rem; width:100%; padding:.65rem .75rem; border:0; border-bottom:1px solid var(--color-border-subtle); background:transparent; color:var(--color-text-primary); text-align:left; cursor:pointer; }
    .suggestion:last-child { border-bottom:0; }.suggestion:hover,.suggestion--active { background:var(--color-primary-soft); }.suggestion__name,.suggestion__meta { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }.suggestion__name { font-size:.8rem; font-weight:700; }.suggestion__meta { color:var(--color-text-secondary); font-size:.68rem; font-variant-numeric:tabular-nums; }.suggestion__price { grid-column:2; grid-row:1 / span 2; align-self:center; color:var(--color-primary); font-size:.78rem; font-variant-numeric:tabular-nums; }.suggestion-state { margin:0; padding:.75rem; color:var(--color-text-secondary); font-size:.72rem; }.suggestion-state--error { color:var(--color-danger); }
    @media(max-width:680px) { .scan { grid-template-columns:1fr; } }
  `],
})
export class BarcodeReader {
  private readonly api = inject(PosApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly nameSearch$ = new Subject<string>();
  private readonly host = inject(ElementRef<HTMLElement>);
  @Output() readonly scanned = new EventEmitter<string>();
  @Output() readonly nameSearched = new EventEmitter<string>();
  @Output() readonly productSelected = new EventEmitter<string>();
  @Input() disabled = false;
  @ViewChild('codeInput') private codeInput?: ElementRef<HTMLInputElement>;
  @ViewChild('nameInput') private nameInput?: ElementRef<HTMLInputElement>;
  protected code = '';
  protected name = '';
  protected suggestions: ProductSuggestion[] = [];
  protected suggestionsLoading = false;
  protected suggestionError = '';
  protected nameFocused = false;
  protected activeSuggestion = -1;

  constructor() {
    this.nameSearch$.pipe(
      map((value) => value.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      switchMap((query) => {
        if (query.length < 4) return of({ content: [] as ProductSuggestion[] });
        this.suggestionsLoading = true;
        this.suggestionError = '';
        return this.api.productSuggestions(query).pipe(
          catchError(() => { this.suggestionError = 'No fue posible consultar productos.'; return of({ content: [] as ProductSuggestion[] }); }),
        );
      }),
    ).subscribe((page) => {
      this.suggestions = page.content;
      this.suggestionsLoading = false;
      this.activeSuggestion = -1;
      this.changeDetector.markForCheck();
    });
    this.destroyRef.onDestroy(() => this.nameSearch$.complete());
  }

  focus(): void { queueMicrotask(() => this.codeInput?.nativeElement.focus()); }
  protected submitCode(): void {
    const value = this.code.trim();
    if (!value || this.disabled) return;
    this.code = '';
    this.scanned.emit(value);
    this.focus();
  }
  protected submitName(): void {
    const value = this.name.trim();
    if (!value || this.disabled) return;
    if (this.activeSuggestion >= 0 && this.suggestions[this.activeSuggestion]) {
      this.selectSuggestion(this.suggestions[this.activeSuggestion]);
      return;
    }
    this.name = '';
    this.nameSearched.emit(value);
    queueMicrotask(() => this.nameInput?.nativeElement.focus());
  }
  protected clearCode(): void { this.code = ''; this.focus(); }
  protected clearName(): void { this.name = ''; this.suggestions = []; this.activeSuggestion = -1; this.nameSearch$.next(''); queueMicrotask(() => this.nameInput?.nativeElement.focus()); }
  protected onNameInput(): void {
    this.nameFocused = true;
    this.suggestionError = '';
    this.activeSuggestion = -1;
    this.nameSearch$.next(this.name);
    if (this.name.trim().length < 4) this.suggestions = [];
  }
  protected onNameKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' && this.suggestions.length) { event.preventDefault(); this.activeSuggestion = (this.activeSuggestion + 1) % this.suggestions.length; }
    else if (event.key === 'ArrowUp' && this.suggestions.length) { event.preventDefault(); this.activeSuggestion = this.activeSuggestion <= 0 ? this.suggestions.length - 1 : this.activeSuggestion - 1; }
    else if (event.key === 'Escape') { event.preventDefault(); this.clearName(); }
  }
  protected selectSuggestion(suggestion: ProductSuggestion): void {
    this.name = '';
    this.suggestions = [];
    this.nameFocused = false;
    this.activeSuggestion = -1;
    this.productSelected.emit(suggestion.sku);
    this.focus();
  }
  protected money(value: number | string | null): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(value || 0));
  }
  @HostListener('document:click', ['$event'])
  protected closeSuggestions(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.nameFocused = false;
  }
}
