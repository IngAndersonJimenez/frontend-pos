import { ChangeDetectorRef, Component, DestroyRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, of, switchMap, catchError } from 'rxjs';
import { Customer } from '../../models/pos.models';
import { PosApi } from '../../services/pos-api';

export interface ElectronicBuyerDraft {
  matchedCustomer: Customer | null;
  documentType: string;
  documentNumber: string;
  customerName: string;
  customerEmail: string;
}

@Component({
  selector: 'app-electronic-buyer-form',
  imports: [FormsModule],
  template: `
    <section class="fe-box" aria-label="Datos para facturación electrónica">
      <div class="fe-box__head">
        <div>
          <h3>Datos del adquirente para Factura Electrónica</h3>
          <p class="fe-box__hint">
            Ingresa el número de documento o el nombre / razón social para buscar automáticamente el cliente.
          </p>
        </div>
        @if (matchedCustomer) {
          <div class="fe-box__head-actions">
            <button
              class="fe-box__clear"
              type="button"
              [disabled]="disabled"
              (click)="toggleEditMatched()"
            >
              {{ editingMatched ? 'Ocultar edición' : 'Editar datos' }}
            </button>
            <button
              class="fe-box__clear"
              type="button"
              [disabled]="disabled"
              (click)="clearMatchedCustomer()"
            >
              Cambiar cliente
            </button>
          </div>
        }
      </div>

      @if (matchedCustomer; as found) {
        <div class="fe-box__match" role="status">
          <div class="fe-box__match-copy">
            <strong>Cliente encontrado en base de datos</strong>
            <span>
              {{ found.nombre }} · {{ found.tipoDocumento || documentType }} {{ found.numeroDocumento }}
              @if (found.correo) {
                · {{ found.correo }}
              }
            </span>
          </div>
          @if (hasCompleteAutoFilledData) {
            <span class="fe-box__badge">Datos diligenciados</span>
          } @else {
            <span class="fe-box__badge fe-box__badge--warn">Falta correo</span>
          }
        </div>
      }

      <div class="fe-box__grid">
        <label>
          Tipo documento *
          <select
            name="feDocumentType"
            [ngModel]="documentType"
            (ngModelChange)="onDocumentTypeChange($event)"
            [disabled]="disabled"
          >
            @for (docType of documentTypes; track docType.value) {
              <option [value]="docType.value">{{ docType.label }}</option>
            }
          </select>
        </label>

        <label>
          Número documento *
          <input
            name="feDocumentNumber"
            maxlength="30"
            placeholder="Ej. 1020304050"
            [ngModel]="documentNumber"
            (ngModelChange)="onDocumentNumberInput($event)"
            (blur)="lookupImmediately(documentNumber, 'document')"
            [disabled]="disabled"
          />
        </label>

        @if (!matchedCustomer || editingMatched) {
          <label>
            Nombre / Razón social *
            <input
              name="feCustomerName"
              maxlength="180"
              placeholder="Escribe para buscar o registrar"
              [ngModel]="customerName"
              (ngModelChange)="onCustomerNameInput($event)"
              [disabled]="disabled"
            />
          </label>
        } @else {
          <div class="fe-box__autofilled">
            <span>Nombre / Razón social (automático)</span>
            <strong>{{ customerName }}</strong>
          </div>
        }

        @if (!matchedCustomer || !matchedHasValidEmail || editingMatched) {
          <label>
            Correo electrónico *
            <input
              name="feCustomerEmail"
              type="email"
              maxlength="150"
              placeholder="cliente@correo.com"
              [ngModel]="customerEmail"
              (ngModelChange)="onEmailInput($event)"
              [disabled]="disabled"
            />
          </label>
        } @else {
          <div class="fe-box__autofilled">
            <span>Correo electrónico (automático)</span>
            <strong>{{ customerEmail }}</strong>
          </div>
        }
      </div>

      @if (searching) {
        <p class="fe-box__status" role="status">Buscando cliente en la base de datos…</p>
      }

      @if (suggestions.length > 0 && !matchedCustomer) {
        <div class="fe-box__suggestions" role="listbox" aria-label="Clientes encontrados">
          <span class="fe-box__suggestions-title">Clientes encontrados (haz clic para diligenciar):</span>
          @for (candidate of suggestions; track candidate.id) {
            <button
              class="fe-box__suggestion"
              type="button"
              [disabled]="disabled"
              (click)="applyCustomer(candidate)"
            >
              <strong>{{ candidate.nombre }}</strong>
              <span>
                {{ candidate.tipoDocumento || 'DOC' }} {{ candidate.numeroDocumento || 'Sin doc.' }}
                @if (candidate.correo) {
                  · {{ candidate.correo }}
                } @else {
                  · Sin correo registrado
                }
              </span>
            </button>
          }
        </div>
      } @else if (searchedNoMatch && !matchedCustomer) {
        <p class="fe-box__status">
          Cliente no encontrado: completa nombre y correo para registrarlo automáticamente al cobrar.
        </p>
      }

      @if (!valid) {
        <small class="fe-box__error">
          Ingresa documento, nombre y un correo electrónico válido para emitir factura electrónica.
        </small>
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .fe-box { display: grid; gap: .65rem; padding: .85rem .95rem; border: 1px solid #b9e1c8; border-radius: .75rem; background: #f6fcf8; }
    .fe-box__head { display: flex; align-items: flex-start; justify-content: space-between; gap: .6rem; }
    .fe-box__head-actions { display: flex; flex: none; gap: .35rem; }
    .fe-box h3 { margin: 0; color: #173e2d; font-size: .85rem; }
    .fe-box__hint { margin: .2rem 0 0; color: #567064; font-size: .73rem; }
    .fe-box__clear { flex: none; padding: .3rem .6rem; border: 1px solid #b9dac8; border-radius: .45rem; background: #fff; color: #086c43; font-size: .72rem; font-weight: 700; cursor: pointer; }
    .fe-box__match { display: flex; align-items: center; justify-content: space-between; gap: .6rem; padding: .55rem .7rem; border: 1px solid #a7dbb8; border-radius: .6rem; background: #eaf8ef; }
    .fe-box__match-copy { display: grid; gap: .15rem; min-width: 0; }
    .fe-box__match-copy strong { color: #125633; font-size: .76rem; }
    .fe-box__match-copy span { color: #2b5944; font-size: .73rem; overflow-wrap: anywhere; }
    .fe-box__badge { flex: none; padding: .2rem .5rem; border-radius: 1rem; background: #138a50; color: #fff; font-size: .68rem; font-weight: 700; }
    .fe-box__badge--warn { background: #c97a16; }
    .fe-box__grid { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
    .fe-box label, .fe-box__autofilled { display: grid; gap: .25rem; font-size: .74rem; font-weight: 600; color: #365044; }
    .fe-box input, .fe-box select { width: 100%; min-width: 0; height: 2.35rem; padding: 0 .55rem; border: 1px solid #cddcd3; border-radius: .55rem; background: #fff; font-size: .82rem; }
    .fe-box__autofilled strong { display: flex; align-items: center; min-height: 2.35rem; padding: 0 .6rem; border: 1px solid #c7e2d1; border-radius: .55rem; background: #edf8f1; color: #173e2d; font-size: .8rem; overflow-wrap: anywhere; }
    .fe-box__status { margin: 0; color: #4d6b5e; font-size: .73rem; }
    .fe-box__suggestions { display: grid; gap: .35rem; padding: .5rem; border: 1px solid #c9e2d2; border-radius: .6rem; background: #fff; }
    .fe-box__suggestions-title { color: #4d6b5e; font-size: .7rem; font-weight: 700; }
    .fe-box__suggestion { display: grid; gap: .1rem; padding: .45rem .55rem; border: 1px solid #e2ede6; border-radius: .45rem; background: #f9fcfa; text-align: left; cursor: pointer; }
    .fe-box__suggestion:hover { border-color: #138a50; background: #edf9f1; }
    .fe-box__suggestion strong { color: #173e2d; font-size: .78rem; }
    .fe-box__suggestion span { color: #567064; font-size: .71rem; }
    .fe-box__error { color: #bd352d; font-size: .74rem; }
    @media (max-width: 650px) { .fe-box__grid { grid-template-columns: 1fr; } .fe-box__match { flex-direction: column; align-items: flex-start; } }
  `],
})
export class ElectronicBuyerForm implements OnChanges {
  @Input() companyId: number | null = null;
  @Input() disabled = false;
  @Input() initialCustomer: Customer | null = null;
  @Output() readonly draftChanged = new EventEmitter<ElectronicBuyerDraft>();

  private readonly api = inject(PosApi);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchTrigger$ = new Subject<{ query: string; source: 'document' | 'name' }>();

  protected matchedCustomer: Customer | null = null;
  protected documentType = 'CC';
  protected documentNumber = '';
  protected customerName = '';
  protected customerEmail = '';
  protected searching = false;
  protected searchedNoMatch = false;
  protected editingMatched = false;
  protected suggestions: Customer[] = [];

  protected readonly documentTypes = [
    { value: 'CC', label: 'Cédula de ciudadanía (CC)' },
    { value: 'NIT', label: 'NIT' },
    { value: 'CE', label: 'Cédula de extranjería (CE)' },
    { value: 'TI', label: 'Tarjeta de identidad (TI)' },
    { value: 'PAS', label: 'Pasaporte (PAS)' },
  ];

  protected get matchedHasValidEmail(): boolean {
    return isValidEmail(this.matchedCustomer?.correo ?? '');
  }

  protected get hasCompleteAutoFilledData(): boolean {
    return Boolean(this.matchedCustomer?.nombre?.trim()) && this.matchedHasValidEmail;
  }

  protected get valid(): boolean {
    return (
      this.documentNumber.trim().length > 0 &&
      this.customerName.trim().length > 0 &&
      isValidEmail(this.customerEmail)
    );
  }

  constructor() {
    this.searchTrigger$
      .pipe(
        debounceTime(250),
        distinctUntilChanged((a, b) => a.query === b.query && a.source === b.source),
        switchMap(({ query, source }) => {
          const trimmed = query.trim();
          if (!this.companyId || trimmed.length < 3) {
            this.searching = false;
            this.suggestions = [];
            this.searchedNoMatch = false;
            this.cdr.markForCheck();
            return of<{ results: Customer[]; source: 'document' | 'name'; query: string } | null>(null);
          }
          this.searching = true;
          this.searchedNoMatch = false;
          this.cdr.markForCheck();
          return this.api.customers(this.companyId, trimmed).pipe(
            switchMap((page) => of({ results: page.content, source, query: trimmed })),
            catchError(() => of({ results: [] as Customer[], source, query: trimmed })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => {
        if (!outcome) return;
        this.handleSearchOutcome(outcome.results, outcome.source, outcome.query);
      });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['initialCustomer'] && this.initialCustomer) {
      this.applyCustomer(this.initialCustomer);
    }
  }

  protected onDocumentTypeChange(value: string): void {
    this.documentType = value;
    if (
      this.matchedCustomer &&
      normalizeDoc(this.matchedCustomer.tipoDocumento || 'CC') !== normalizeDoc(value)
    ) {
      this.matchedCustomer = null;
    }
    this.emitDraft();
    if (this.documentNumber.trim().length >= 3) {
      this.searchTrigger$.next({ query: this.documentNumber.trim(), source: 'document' });
    }
  }

  protected onDocumentNumberInput(value: string): void {
    this.documentNumber = value;
    if (
      this.matchedCustomer &&
      normalizeDoc(this.matchedCustomer.numeroDocumento || '') !== normalizeDoc(value)
    ) {
      this.matchedCustomer = null;
    }
    this.searchedNoMatch = false;
    this.emitDraft();
    this.searchTrigger$.next({ query: value.trim(), source: 'document' });
  }

  protected onCustomerNameInput(value: string): void {
    this.customerName = value;
    if (
      !this.editingMatched &&
      this.matchedCustomer &&
      normalizeText(this.matchedCustomer.nombre) !== normalizeText(value)
    ) {
      this.matchedCustomer = null;
    }
    this.searchedNoMatch = false;
    this.emitDraft();
    if (!this.editingMatched) {
      this.searchTrigger$.next({ query: value.trim(), source: 'name' });
    }
  }

  protected onEmailInput(value: string): void {
    this.customerEmail = value;
    this.emitDraft();
  }

  protected lookupImmediately(rawQuery: string, source: 'document' | 'name'): void {
    const trimmed = rawQuery.trim();
    if (!this.companyId || trimmed.length < 3 || this.matchedCustomer) return;
    this.searching = true;
    this.cdr.markForCheck();
    this.api
      .customers(this.companyId, trimmed)
      .pipe(
        catchError(() => of({ content: [] as Customer[], totalElements: 0, totalPages: 0, number: 0, size: 100 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => this.handleSearchOutcome(page.content, source, trimmed));
  }

  protected applyCustomer(customer: Customer): void {
    this.matchedCustomer = customer;
    this.documentType = customer.tipoDocumento || this.documentType || 'CC';
    this.documentNumber = customer.numeroDocumento || this.documentNumber;
    this.customerName = customer.nombre;
    this.customerEmail = customer.correo || '';
    this.suggestions = [];
    this.searchedNoMatch = false;
    this.searching = false;
    this.editingMatched = false;
    this.emitDraft();
    this.cdr.markForCheck();
  }

  protected toggleEditMatched(): void {
    this.editingMatched = !this.editingMatched;
    this.cdr.markForCheck();
  }

  protected clearMatchedCustomer(): void {
    this.matchedCustomer = null;
    this.documentType = 'CC';
    this.documentNumber = '';
    this.customerName = '';
    this.customerEmail = '';
    this.suggestions = [];
    this.searchedNoMatch = false;
    this.editingMatched = false;
    this.emitDraft();
    this.cdr.markForCheck();
  }

  private handleSearchOutcome(results: Customer[], source: 'document' | 'name', query: string): void {
    this.searching = false;
    const normalizedQuery = normalizeDoc(query);

    if (source === 'document') {
      const exactMatches = results.filter(
        (c) => normalizeDoc(c.numeroDocumento || '') === normalizedQuery,
      );
      const bestExact =
        exactMatches.find(
          (c) => normalizeDoc(c.tipoDocumento || 'CC') === normalizeDoc(this.documentType),
        ) ?? exactMatches[0];

      if (bestExact) {
        this.applyCustomer(bestExact);
        return;
      }
    } else if (source === 'name') {
      const exactNameMatches = results.filter(
        (c) => normalizeText(c.nombre) === normalizeText(query) && Boolean(c.numeroDocumento),
      );
      if (exactNameMatches.length === 1) {
        this.applyCustomer(exactNameMatches[0]);
        return;
      }
    }

    this.suggestions = results.slice(0, 5);
    this.searchedNoMatch = results.length === 0;
    this.cdr.markForCheck();
  }

  private emitDraft(): void {
    this.draftChanged.emit({
      matchedCustomer: this.matchedCustomer,
      documentType: this.documentType,
      documentNumber: this.documentNumber,
      customerName: this.customerName,
      customerEmail: this.customerEmail,
    });
  }
}

function normalizeDoc(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('es-CO');
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
