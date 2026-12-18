import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PosApi } from '../../services/pos-api';
import { Customer } from '../../models/pos.models';

@Component({
  selector:'app-customer-picker', imports:[FormsModule],
  template:`<section class="customer"><label for="customer-search">Cliente (opcional)</label>
    @if (loading) { <p class="hint">Consultando clientes…</p> }
    <select id="customer-search" [ngModel]="selectedId" (ngModelChange)="select($event)" [disabled]="loading || !customers.length">
      <option [ngValue]="null">Consumidor final</option>
      @for (customer of customers; track customer.id) { <option [ngValue]="customer.id">{{ customer.nombre }}{{ customer.numeroDocumento ? ' · ' + customer.numeroDocumento : '' }}</option> }
    </select>
    @if (error) { <small class="error">{{ error }}</small> }
    @if (!loading && !customers.length) { <small class="hint">No se encontraron clientes activos en la primera página.</small> }
  </section>`,
  styles:[`:host{display:block}.customer{display:grid;gap:.5rem}label{font-weight:650}.customer select{height:2.8rem;padding:0 .7rem;border:1px solid var(--color-border-strong);border-radius:var(--radius-control);background:var(--color-surface);color:var(--color-text-primary)}.hint,.error{margin:0;font-size:.78rem}.hint{color:var(--color-text-secondary)}.error{color:var(--color-danger)}`],
})
export class CustomerPicker implements OnChanges {
  @Input() companyId: number | null = null;
  @Output() readonly customerSelected = new EventEmitter<Customer | null>();
  private readonly api = inject(PosApi);
  private readonly changeDetector = inject(ChangeDetectorRef);
  protected customers: Customer[] = [];
  protected selectedId: number | null = null;
  protected loading = false;
  protected error = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['companyId']) this.load();
  }
  protected select(id: number | null): void {
    this.selectedId = id;
    this.customerSelected.emit(this.customers.find((customer) => customer.id === Number(id)) ?? null);
  }
  private load(): void {
    this.customers = []; this.selectedId = null; this.customerSelected.emit(null); this.error = '';
    if (!this.companyId || this.companyId <= 0) return;
    this.loading = true;
    this.api.customers(this.companyId).subscribe({
      next: (page) => {
        this.customers = page.content.filter((customer) => customer.activo);
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.error = 'No fue posible consultar clientes.';
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }
}
