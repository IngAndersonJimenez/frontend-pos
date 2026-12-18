import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ProductoApi } from '../../../catalogos/productos/producto-api';
import { PosApi } from '../../../ventas/services/pos-api';

export interface SelectedProductSummary {
  id: number;
  sku: string;
  descripcion: string;
}

@Component({
  selector: 'app-product-search-picker',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (selected) {
      <div class="picked">
        <div class="picked__copy">
          <strong>{{ selected.descripcion }}</strong>
          <span class="mono">{{ selected.sku }}</span>
        </div>
        <button
          class="picked__clear"
          type="button"
          title="Cambiar producto"
          [disabled]="disabled"
          (click)="clearSelection()"
        >
          Cambiar
        </button>
      </div>
    } @else {
      <div class="picker">
        <input
          type="search"
          [placeholder]="placeholder"
          [disabled]="disabled"
          [ngModel]="query()"
          (ngModelChange)="onQueryInput($event)"
          (keydown)="onKeydown($event)"
          (focus)="openDropdown()"
          (blur)="scheduleClose()"
          autocomplete="off"
        />
        @if (searching()) {
          <span class="picker__state">Buscando…</span>
        }
        @if (dropdownOpen() && (results().length > 0 || noMatches())) {
          <div class="picker__menu" role="listbox">
            @for (item of results(); track item.id; let idx = $index) {
              <button
                class="picker__option"
                [class.picker__option--active]="idx === activeIndex()"
                type="button"
                (mousedown)="$event.preventDefault(); select(item)"
              >
                <strong>{{ item.descripcion }}</strong>
                <span class="mono">{{ item.sku }}</span>
              </button>
            }
            @if (noMatches()) {
              <div class="picker__empty">Sin coincidencias para “{{ query() }}”.</div>
            }
          </div>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .picked { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 2.35rem; padding: .3rem .55rem; border: 1px solid #a7dbb8; border-radius: .55rem; background: #eefaf2; }
    .picked__copy { display: grid; min-width: 0; }
    .picked__copy strong { color: #124d2d; font-size: .8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picked__clear { flex: none; padding: .2rem .45rem; border: 1px solid #b9dac8; border-radius: .4rem; background: #fff; color: #086c43; font-size: .7rem; font-weight: 700; cursor: pointer; }
    .picker { position: relative; width: 100%; }
    .picker input { width: 100%; min-width: 0; height: 2.35rem; padding: 0 .6rem; border: 1px solid #cddcd3; border-radius: .55rem; background: #fff; font-size: .82rem; box-sizing: border-box; }
    .picker input:focus { outline: 2px solid rgb(19 138 80 / 25%); border-color: #138a50; }
    .picker__state { position: absolute; right: .55rem; top: 50%; transform: translateY(-50%); color: #687a72; font-size: .7rem; pointer-events: none; }
    .picker__menu { position: absolute; z-index: 40; left: 0; right: 0; top: calc(100% + 4px); max-height: 15rem; overflow-y: auto; border: 1px solid #c6dcd0; border-radius: .6rem; background: #fff; box-shadow: 0 10px 28px rgb(15 45 30 / 16%); }
    .picker__option { display: flex; align-items: center; justify-content: space-between; gap: .5rem; width: 100%; padding: .5rem .65rem; border: 0; border-bottom: 1px solid #eef4f0; background: #fff; text-align: left; cursor: pointer; }
    .picker__option:last-child { border-bottom: 0; }
    .picker__option:hover, .picker__option--active { background: #edf9f1; }
    .picker__option strong { color: #173e2d; font-size: .79rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picker__empty { padding: .6rem .75rem; color: #687a72; font-size: .76rem; }
    .mono { color: #567064; font-size: .71rem; font-variant-numeric: tabular-nums; flex: none; }
  `],
})
export class ProductSearchPicker {
  @Input() selected: SelectedProductSummary | null = null;
  @Input() disabled = false;
  @Input() placeholder = 'Buscar por nombre, SKU o escanear código + Enter…';
  @Output() readonly selectedChange = new EventEmitter<SelectedProductSummary | null>();

  private readonly productoApi = inject(ProductoApi);
  private readonly posApi = inject(PosApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly query$ = new Subject<string>();

  protected readonly query = signal('');
  protected readonly results = signal<SelectedProductSummary[]>([]);
  protected readonly searching = signal(false);
  protected readonly dropdownOpen = signal(false);
  protected readonly noMatches = signal(false);
  protected readonly activeIndex = signal(0);

  constructor() {
    this.query$
      .pipe(
        debounceTime(220),
        distinctUntilChanged(),
        switchMap((term) => {
          const clean = term.trim();
          if (clean.length < 2) {
            this.searching.set(false);
            this.results.set([]);
            this.noMatches.set(false);
            return of<SelectedProductSummary[] | null>(null);
          }
          this.searching.set(true);
          this.noMatches.set(false);
          return this.productoApi.listar({ q: clean, activo: true, page: 0, size: 12 }).pipe(
            switchMap((page) =>
              of(
                page.content.map((p) => ({
                  id: p.id,
                  sku: p.sku,
                  descripcion: p.descripcion,
                })),
              ),
            ),
            catchError(() => of([] as SelectedProductSummary[])),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => {
        if (list === null) return;
        this.searching.set(false);
        this.results.set(list);
        this.activeIndex.set(0);
        this.noMatches.set(list.length === 0 && this.query().trim().length >= 2);
        this.dropdownOpen.set(true);
      });
  }

  protected onQueryInput(value: string): void {
    this.query.set(value);
    this.query$.next(value);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const list = this.results();
    if (event.key === 'ArrowDown' && list.length) {
      event.preventDefault();
      this.dropdownOpen.set(true);
      this.activeIndex.set((this.activeIndex() + 1) % list.length);
      return;
    }
    if (event.key === 'ArrowUp' && list.length) {
      event.preventDefault();
      this.activeIndex.set((this.activeIndex() - 1 + list.length) % list.length);
      return;
    }
    if (event.key === 'Escape') {
      this.dropdownOpen.set(false);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (this.dropdownOpen() && list.length > 0) {
        this.select(list[this.activeIndex()] ?? list[0]);
        return;
      }
      const code = this.query().trim();
      if (code.length >= 2) {
        this.lookupByBarcodeOrSearch(code);
      }
    }
  }

  protected openDropdown(): void {
    if (this.results().length > 0 || this.noMatches()) {
      this.dropdownOpen.set(true);
    }
  }

  protected scheduleClose(): void {
    setTimeout(() => this.dropdownOpen.set(false), 150);
  }

  protected select(item: SelectedProductSummary): void {
    this.selected = item;
    this.query.set('');
    this.results.set([]);
    this.noMatches.set(false);
    this.dropdownOpen.set(false);
    this.selectedChange.emit(item);
  }

  protected clearSelection(): void {
    this.selected = null;
    this.query.set('');
    this.results.set([]);
    this.noMatches.set(false);
    this.dropdownOpen.set(false);
    this.selectedChange.emit(null);
  }

  private lookupByBarcodeOrSearch(code: string): void {
    this.searching.set(true);
    this.posApi
      .findProductByBarcode(code)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((product) => {
        if (product && product.activo) {
          this.searching.set(false);
          this.select({ id: product.id, sku: product.sku, descripcion: product.descripcion });
          return;
        }
        this.productoApi
          .listar({ q: code, activo: true, page: 0, size: 12 })
          .pipe(
            catchError(() => of({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 })),
            takeUntilDestroyed(this.destroyRef),
          )
          .subscribe((page) => {
            this.searching.set(false);
            const mapped = page.content.map((p) => ({ id: p.id, sku: p.sku, descripcion: p.descripcion }));
            if (mapped.length === 1) {
              this.select(mapped[0]);
              return;
            }
            this.results.set(mapped);
            this.activeIndex.set(0);
            this.noMatches.set(mapped.length === 0);
            this.dropdownOpen.set(true);
          });
      });
  }
}
