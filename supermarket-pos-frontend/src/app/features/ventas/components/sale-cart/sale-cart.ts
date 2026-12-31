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
              <tr><td class="empty" colspan="8"><span class="empty__icon" aria-hidden="true">▦</span><strong>La lista está vacía</strong><span>Escanea un producto para iniciar la venta.</span></td></tr>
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
    :host{display:block;min-width:0}.cart{overflow:hidden;border:1px solid #dce8e2;border-radius:1rem;background:#fff;box-shadow:0 5px 18px rgb(20 65 45 / 5%)}
    .cart__heading{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1rem 1.1rem .8rem}.eyebrow{margin:0 0 .25rem;color:#138a50;font-size:.76rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase}h2{display:flex;align-items:center;gap:.5rem;margin:0;color:#173e2d;font-size:1.12rem}h2 span{display:inline-grid;min-width:1.45rem;height:1.45rem;place-items:center;padding:0 .25rem;border-radius:1rem;background:#eaf7ef;color:#16874f;font-size:.78rem}
    .clear-link{border:0;background:transparent;color:#b93830;font-size:.84rem;font-weight:700;cursor:pointer}.clear-link:disabled{opacity:.4;cursor:not-allowed}
    .cart__table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left;white-space:nowrap}thead{background:#f3f7f4}th{padding:.7rem .75rem;color:#687a72;font-size:.76rem;font-weight:750}td{padding:.78rem .75rem;border-top:1px solid #edf1ee;color:#31433a;font-size:.86rem}tbody tr:hover{background:#fbfdfb}.number{text-align:right}.product-cell{min-width:12rem;max-width:22rem}.product-cell strong,.product-cell small{display:block;overflow:hidden;text-overflow:ellipsis}.product-cell strong{color:#1b3126;font-size:.9rem}.product-cell small{max-width:20rem;margin-top:.2rem;color:#7b8982;font-size:.76rem}.sku-cell{color:#607168;font-variant-numeric:tabular-nums}.tax-total{color:#80651b;font-weight:700}.line-total{color:#193c2a;font-weight:800}
    .quantity-control{display:flex;align-items:center;gap:.28rem}.quantity-control button{display:grid;width:1.8rem;height:1.8rem;place-items:center;border:0;border-radius:50%;background:#e9f7ee;color:#16874f;font-size:1.08rem;font-weight:800;cursor:pointer}.quantity-control button:first-child{background:#fff0ed;color:#bc3d35}.quantity-control button:disabled{opacity:.4;cursor:not-allowed}.quantity-control input,.discount-control input{width:3.4rem;height:2rem;padding:0 .25rem;border:1px solid #dce6df;border-radius:.4rem;text-align:center;font-size:.82rem;font-variant-numeric:tabular-nums}.discount-control{position:relative;display:inline-flex;align-items:center}.discount-control input{width:5.4rem;text-align:right;padding:0 .4rem 0 1rem}.currency-prefix{position:absolute;left:.4rem;color:#7b8982;font-size:.75rem;pointer-events:none}
    .remove-button{display:grid;width:1.8rem;height:1.8rem;place-items:center;border:0;border-radius:.45rem;background:#fff1ef;color:#b93830;font-size:1.2rem;cursor:pointer}.empty{height:13rem;text-align:center;white-space:normal}.empty__icon,.empty strong,.empty span{display:block}.empty__icon{margin-bottom:.5rem;color:#9fb8a8;font-size:1.65rem}.empty strong{color:#34483c;font-size:.92rem}.empty span{margin-top:.25rem;color:#7a8880;font-size:.8rem}
    .cart__summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.85rem 1rem;border-top:1px solid #e8eee9;background:#fbfdfb;color:#65766c;font-size:.82rem}.cart__summary div{display:flex;align-items:center;gap:.8rem}.cart__summary strong{color:#14834e;font-size:1.08rem}.cart__disclaimer{margin:0;padding:0 1rem .8rem;background:#fbfdfb;color:#829087;font-size:.72rem}
    .visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    .presentation-select{margin-top:.3rem;height:1.75rem;padding:0 .35rem;border:1px solid #cddcd3;border-radius:.4rem;background:#f7fbf8;color:#1b3126;font-size:.76rem;max-width:14rem}
    @media(max-width:720px){.cart__table-wrap{overflow-x:auto}table{min-width:860px}.cart__heading{padding:.85rem}.cart__summary{align-items:flex-start;flex-direction:column}.cart__summary div{width:100%;justify-content:space-between}}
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
    return Number(line.product.precioVenta || 0) * this.factor(line);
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
    return Math.max(0, Number(line.product.precioVenta || 0) * line.quantity * this.factor(line));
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
