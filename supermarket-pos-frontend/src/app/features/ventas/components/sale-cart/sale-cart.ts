import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CartLine, ProductPresentation } from '../../models/pos.models';
import { estimateCartLine } from '../../utils/tax-estimate';

@Component({
  selector: 'app-sale-cart',
  imports: [FormsModule],
  template: `
    <section class="cart" aria-labelledby="cart-title">
      <header class="cart__heading">
        <div><p class="eyebrow">Venta en curso</p><h2 id="cart-title">Productos escaneados <span>{{ lines.length }}</span></h2></div>
        <button class="clear-link" type="button" (click)="clear.emit()" [disabled]="!lines.length">Vaciar lista</button>
      </header>
      <div class="cart__table-wrap">
        <table>
          <thead><tr><th scope="col">Producto</th><th scope="col">SKU</th><th scope="col" class="number">Precio unitario</th><th scope="col">Cantidad</th><th scope="col">Descuento</th><th scope="col" class="number">Impuestos</th><th scope="col" class="number">Total estimado</th><th scope="col"><span class="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>
            @if (!lines.length) {
              <tr class="empty-row"><td class="empty" colspan="8"><span class="empty__icon" aria-hidden="true">▦</span><strong>La lista está vacía</strong><span>Escanea un producto para iniciar la venta.</span></td></tr>
            } @else {
              @for (line of lines; track line.product.id) {
                <tr>
                  <td class="product-cell">
                    <strong>{{ line.product.descripcion }}</strong>
                    @if (sellablePresentations(line).length) {
                      <select
                        class="presentation-select"
                        [attr.aria-label]="'Presentación de ' + line.product.descripcion"
                        [ngModel]="line.presentationId ?? null"
                        (ngModelChange)="presentationChanged.emit({ id: line.product.id, presentationId: $event })"
                      >
                        <option [ngValue]="null">Unidad base (×1)</option>
                        @for (pr of sellablePresentations(line); track pr.id) {
                          <option [ngValue]="pr.id">{{ pr.nombre }} (×{{ pr.factorABase }})</option>
                        }
                      </select>
                    }
                    @if (line.availableStock !== undefined && line.availableStock !== null) {
                      <small>
                        Disponible en bodega: {{ line.availableStock }}
                        @if (factor(line) > 1) {
                          · Descuenta {{ baseQty(line) }} uds base
                        }
                      </small>
                    } @else if (factor(line) > 1) {
                      <small>Descuenta {{ baseQty(line) }} uds base</small>
                    }
                  </td>
                  <td class="sku-cell">{{ line.product.sku }}</td>
                  <td class="number">{{ money(unitDisplayPrice(line)) }}</td>
                  <td><div class="quantity-control">
                    <button type="button" [attr.aria-label]="'Restar cantidad de ' + line.product.descripcion" [disabled]="line.quantity <= step(line)" (click)="adjust(line, -1)">−</button>
                    <input type="number" min="0.001" [max]="maxQuantity(line)" [step]="step(line)" [attr.aria-label]="'Cantidad de ' + line.product.descripcion" [ngModel]="line.quantity" (ngModelChange)="quantityChanged.emit({id:line.product.id,value:+$event})" />
                    <button type="button" [attr.aria-label]="'Aumentar cantidad de ' + line.product.descripcion" [disabled]="maxQuantity(line) !== null && line.quantity + step(line) > maxQuantity(line)!" (click)="adjust(line, 1)">+</button>
                  </div></td>
                  <td><label class="discount-control"><span class="visually-hidden">Descuento de {{ line.product.descripcion }}</span><span class="currency-prefix">$</span><input type="number" min="0" step="0.01" [max]="gross(line)" [ngModel]="line.discount" (ngModelChange)="discountChanged.emit({id:line.product.id,value:+$event})" aria-label="Descuento" /></label></td>
                  <td class="number tax-total">{{ money(taxTotal(line)) }}</td>
                  <td class="number line-total">{{ money(estimate(line)) }}</td>
                  <td><button class="remove-button" type="button" [attr.aria-label]="'Quitar ' + line.product.descripcion" (click)="remove.emit(line.product.id)">×</button></td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>
      @if (lines.length) {
        <footer class="cart__summary"><span>{{ lines.length }} productos · {{ unitCount }} unidades</span><div><span>Subtotal estimado</span><strong>{{ money(estimatedSubtotal) }}</strong></div></footer>
      }
      <p class="cart__disclaimer">Los totales en pantalla son de referencia; al finalizar la venta el servidor cotiza impuestos y total definitivo.</p>
    </section>
  `,
  styles: [`
    :host{display:block;min-width:0}
    .cart{overflow:hidden;border:1px solid var(--color-border);border-radius:.85rem;background:var(--color-surface);box-shadow:var(--shadow-card);font-variant-numeric:tabular-nums}
    .cart__heading{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.75rem 1rem;border-bottom:1px solid var(--color-border)}
    .eyebrow{margin:0 0 .1rem;color:var(--color-primary);font-size:.68rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
    h2{display:flex;align-items:center;gap:.45rem;margin:0;color:var(--color-brand-900);font-size:1rem;font-weight:800}
    h2 span{display:inline-grid;min-width:1.4rem;height:1.4rem;place-items:center;padding:0 .35rem;border-radius:999px;background:var(--color-primary-soft);color:var(--color-primary);font-size:.75rem;font-weight:800}
    .clear-link{border:0;background:transparent;color:var(--color-danger);font-size:.78rem;font-weight:700;cursor:pointer}.clear-link:disabled{opacity:.4;cursor:not-allowed}
    .cart__table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left;white-space:nowrap}
    th{position:sticky;top:0;z-index:1;padding:.65rem .75rem;background:#f8fafc;border-bottom:1px solid var(--color-border);color:#475569;font-size:.74rem;font-weight:700}
    td{padding:.68rem .75rem;border-top:1px solid var(--color-border-subtle);color:var(--color-text-primary);font-size:.84rem}
    tbody tr:not(.empty-row):nth-child(even){background:#fbfcfe}tbody tr:not(.empty-row):hover{background:#eef7f6}.empty-row,.empty-row:hover{background:#fff!important}.number{text-align:right}
    .product-cell{min-width:13rem;max-width:24rem}.product-cell strong,.product-cell small{display:block;overflow:hidden;text-overflow:ellipsis}
    .product-cell strong{color:var(--color-brand-900);font-size:.86rem}.product-cell small{max-width:22rem;margin-top:.18rem;color:var(--color-text-secondary);font-size:.72rem}
    .sku-cell{color:var(--color-text-secondary);font-size:.78rem}.tax-total{color:#92400e;font-weight:700}.line-total{color:var(--color-brand-900);font-size:.92rem;font-weight:800}
    .quantity-control{display:flex;align-items:center;gap:.3rem}
    .quantity-control button{display:grid;width:1.85rem;height:1.85rem;place-items:center;border:1px solid #bbf7d0;border-radius:50%;background:#dcfce7;color:#15803d;font-size:1.05rem;font-weight:800;line-height:1;cursor:pointer}
    .quantity-control button:first-child{border-color:#fecaca;background:#fee2e2;color:#b91c1c}.quantity-control button:disabled{opacity:.4;cursor:not-allowed}
    .quantity-control input,.discount-control input{width:3.4rem;height:1.95rem;padding:0 .25rem;border:1px solid var(--color-border-strong);border-radius:.45rem;background:#fff;text-align:center;font-size:.82rem;font-weight:700}
    .discount-control{position:relative;display:inline-flex;align-items:center}.discount-control input{width:5.4rem;text-align:right;padding:0 .4rem 0 1rem;font-weight:600}
    .currency-prefix{position:absolute;left:.4rem;color:var(--color-text-secondary);font-size:.74rem;pointer-events:none}
    .remove-button{display:grid;width:1.85rem;height:1.85rem;place-items:center;border:0;border-radius:.45rem;background:#fef2f2;color:var(--color-danger);font-size:1.15rem;cursor:pointer}
    .empty{height:15rem;text-align:center;white-space:normal}.empty__icon,.empty strong,.empty span{display:block}.empty__icon{margin-bottom:.45rem;color:#94a3b8;font-size:1.85rem}.empty strong{color:var(--color-brand-900);font-size:.95rem}.empty span{margin-top:.2rem;color:var(--color-text-secondary);font-size:.8rem}
    .cart__summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.7rem 1rem;border-top:1px solid var(--color-border);background:#f8fafc;color:var(--color-text-secondary);font-size:.8rem}
    .cart__summary div{display:flex;align-items:center;gap:.65rem}.cart__summary strong{color:var(--color-primary);font-size:1.02rem;font-weight:800}
    .cart__disclaimer{margin:0;padding:0 1rem .65rem;background:#f8fafc;color:var(--color-text-secondary);font-size:.71rem}
    .visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    .presentation-select{margin-top:.25rem;height:1.65rem;padding:0 .5rem;border:1px solid var(--color-border-strong);border-radius:999px;background:#f8fafc;color:var(--color-text-primary);font-size:.72rem;font-weight:600;max-width:14rem}
    @media(max-width:720px){table{min-width:860px}.cart__heading{padding:.75rem}.cart__summary{align-items:flex-start;flex-direction:column}.cart__summary div{width:100%;justify-content:space-between}}
  `],
})
export class SaleCart {
  @Input() lines: CartLine[] = [];
  @Output() readonly quantityChanged = new EventEmitter<{ id: number; value: number }>();
  @Output() readonly presentationChanged = new EventEmitter<{ id: number; presentationId: number | null }>();
  @Output() readonly discountChanged = new EventEmitter<{ id: number; value: number }>();
  @Output() readonly remove = new EventEmitter<number>();
  @Output() readonly clear = new EventEmitter<void>();

  protected get unitCount(): number { return this.lines.reduce((sum, line) => sum + line.quantity, 0); }
  protected get estimatedSubtotal(): number { return this.lines.reduce((sum, line) => sum + this.estimate(line), 0); }
  protected sellablePresentations(line: CartLine): ProductPresentation[] {
    return (line.product.presentaciones ?? []).filter((p) => p.activo && p.permiteVenta);
  }
  protected factor(line: CartLine): number {
    return Math.max(0.000001, Number(line.presentationFactor ?? 1));
  }
  protected baseQty(line: CartLine): number {
    return Number((line.quantity * this.factor(line)).toFixed(3));
  }
  protected unitDisplayPrice(line: CartLine): number {
    const volDiscPct = Math.min(99.99, Math.max(0, Number(line.presentationDiscountPct ?? 0)));
    const base = Number(line.product.precioVenta || 0) * this.factor(line);
    return volDiscPct > 0 ? base * (1 - volDiscPct / 100) : base;
  }
  protected maxQuantity(line: CartLine): number | null {
    if (line.availableStock === undefined || line.availableStock === null) return null;
    const f = this.factor(line);
    const raw = line.availableStock / f;
    return line.product.permiteFraccion ? Number(raw.toFixed(3)) : Math.floor(raw);
  }
  protected step(line: CartLine): number { return line.product.permiteFraccion ? 0.001 : 1; }
  protected adjust(line: CartLine, direction: -1 | 1): void {
    const increment = this.step(line);
    const next = Math.max(increment, Number((line.quantity + increment * direction).toFixed(3)));
    this.quantityChanged.emit({ id: line.product.id, value: next });
  }
  protected gross(line: CartLine): number {
    return Math.max(0, this.unitDisplayPrice(line) * line.quantity);
  }
  protected estimate(line: CartLine): number {
    return estimateCartLine(line).lineTotal;
  }
  protected taxTotal(line: CartLine): number {
    return estimateCartLine(line).taxTotal;
  }
  protected money(value: number | string | null): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(value || 0));
  }
}
