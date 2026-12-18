import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { switchMap } from 'rxjs';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import {
  ProductSearchPicker,
  SelectedProductSummary,
} from '../../compras/components/product-search-picker/product-search-picker';
import { PromocionApi } from './promocion-api';
import {
  EstadoPromocionFilter,
  PROMOCION_TYPES,
  Promocion,
  PromocionProductoResumen,
  TipoPromocion,
} from './promocion.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ConfirmDialog, ProductSearchPicker],
  selector: 'app-promocion-page',
  styleUrl: './promocion-page.scss',
  templateUrl: './promocion-page.html',
})
export class PromocionPage implements OnInit {
  private readonly api = inject(PromocionApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly promoTypes = PROMOCION_TYPES;
  protected readonly statusTabs: { value: EstadoPromocionFilter; label: string }[] = [
    { value: 'TODAS', label: 'Todas' },
    { value: 'ACTIVA', label: 'Activas' },
    { value: 'BORRADOR', label: 'Borradores' },
    { value: 'FINALIZADA', label: 'Finalizadas' },
    { value: 'CANCELADA', label: 'Canceladas' },
  ];

  protected readonly items = signal<Promocion[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly q = signal('');
  protected readonly statusFilter = signal<EstadoPromocionFilter>('TODAS');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  // Full-page form workspace
  protected readonly formOpen = signal(false);
  protected editingId: number | null = null;
  protected editingStatus: string | null = null;
  protected nombre = '';
  protected descripcion = '';
  protected tipo: TipoPromocion = 'PORCENTAJE';
  protected valor: number | null = 10;
  protected fechaInicio = '';
  protected fechaFin = '';
  protected activateNow = true;
  protected selectedProducts: PromocionProductoResumen[] = [];
  protected pickerSelection: SelectedProductSummary | null = null;

  protected readonly actionTarget = signal<{ action: 'finalizar' | 'cancelar'; promo: Promocion } | null>(null);

  ngOnInit(): void {
    this.load(0);
  }

  protected load(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listar({ estado: this.statusFilter(), q: this.q(), page: targetPage, size: 15 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.items.set(res.content);
          this.page.set(res.number);
          this.totalPages.set(res.totalPages);
          this.totalElements.set(res.totalElements);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las promociones.'));
        },
      });
  }

  protected selectStatus(status: EstadoPromocionFilter): void {
    this.statusFilter.set(status);
    this.load(0);
  }

  protected currentTypeMeta() {
    return this.promoTypes.find((t) => t.value === this.tipo) ?? this.promoTypes[0];
  }

  protected openCreate(): void {
    this.editingId = null;
    this.editingStatus = null;
    this.nombre = '';
    this.descripcion = '';
    this.tipo = 'PORCENTAJE';
    this.valor = 10;
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
    this.fechaInicio = this.toLocalDatetimeInput(now);
    this.fechaFin = this.toLocalDatetimeInput(nextWeek);
    this.activateNow = true;
    this.selectedProducts = [];
    this.pickerSelection = null;
    this.error.set('');
    this.notice.set('');
    this.formOpen.set(true);
  }

  protected openEdit(promo: Promocion): void {
    this.editingId = promo.id;
    this.editingStatus = promo.estado;
    this.nombre = promo.nombre;
    this.descripcion = promo.descripcion || '';
    this.tipo = (promo.tipo as TipoPromocion) || 'PORCENTAJE';
    this.valor = promo.valor;
    this.fechaInicio = (promo.fechaInicio || '').slice(0, 16);
    this.fechaFin = (promo.fechaFin || '').slice(0, 16);
    this.activateNow = false;
    this.selectedProducts = [...(promo.productos ?? [])];
    this.pickerSelection = null;
    this.error.set('');
    this.notice.set('');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.error.set('');
  }

  protected addProductFromPicker(product: SelectedProductSummary | null): void {
    if (!product) return;
    if (!this.selectedProducts.some((p) => p.id === product.id)) {
      this.selectedProducts = [
        ...this.selectedProducts,
        { id: product.id, sku: product.sku, descripcion: product.descripcion },
      ];
    }
    this.pickerSelection = null;
  }

  protected removeProduct(id: number): void {
    this.selectedProducts = this.selectedProducts.filter((p) => p.id !== id);
  }

  protected submitForm(): void {
    if (this.saving()) return;
    if (!this.nombre.trim()) {
      this.error.set('El nombre de la promoción es obligatorio.');
      return;
    }
    const val = Number(this.valor);
    if (!Number.isFinite(val) || val <= 0) {
      this.error.set('El valor de la promoción debe ser mayor que cero.');
      return;
    }
    if (!this.fechaInicio || !this.fechaFin || this.fechaFin <= this.fechaInicio) {
      this.error.set('La fecha fin debe ser posterior a la fecha de inicio.');
      return;
    }
    if ((this.activateNow || this.editingStatus === 'ACTIVA') && !this.selectedProducts.length) {
      this.error.set('Asocia al menos un producto para activar la promoción.');
      return;
    }

    const payload = {
      empresaId: null,
      nombre: this.nombre.trim(),
      descripcion: this.descripcion.trim() || null,
      tipo: this.tipo,
      valor: val,
      fechaInicio: this.fechaInicio.length === 16 ? `${this.fechaInicio}:00` : this.fechaInicio,
      fechaFin: this.fechaFin.length === 16 ? `${this.fechaFin}:00` : this.fechaFin,
      productoIds: this.selectedProducts.map((p) => p.id),
    };

    this.saving.set(true);
    this.error.set('');

    const req$ = this.editingId
      ? this.api.actualizar(this.editingId, payload)
      : this.activateNow
        ? this.api.crear(payload).pipe(switchMap((draft) => this.api.activar(draft.id)))
        : this.api.crear(payload);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.notice.set(
          saved.estado === 'ACTIVA'
            ? `Promoción “${saved.nombre}” activa. Los descuentos se aplicarán automáticamente al cotizar y cobrar en caja.`
            : `Promoción “${saved.nombre}” guardada correctamente.`,
        );
        this.load(this.editingId ? this.page() : 0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible guardar la promoción.'));
      },
    });
  }

  protected activatePromo(promo: Promocion): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .activar(promo.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.notice.set(`Promoción “${updated.nombre}” activada.`);
          this.load(this.page());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible activar la promoción.'));
        },
      });
  }

  protected confirmAction(): void {
    const target = this.actionTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const req$ = target.action === 'finalizar' ? this.api.finalizar(target.promo.id) : this.api.cancelar(target.promo.id);
    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.actionTarget.set(null);
        this.notice.set(`Promoción “${updated.nombre}” marcada como ${updated.estado}.`);
        this.load(this.page());
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.actionTarget.set(null);
        this.error.set(httpErrorMessage(err, 'No fue posible actualizar el estado de la promoción.'));
      },
    });
  }

  protected benefitLabel(promo: Promocion): string {
    switch (promo.tipo) {
      case 'PORCENTAJE':
        return `${promo.valor}% de descuento`;
      case 'VALOR_FIJO':
        return `-$${Math.round(promo.valor).toLocaleString('es-CO')} / ud`;
      case 'PRECIO_ESPECIAL':
        return `Precio oferta $${Math.round(promo.valor).toLocaleString('es-CO')}`;
      case 'CANTIDAD_X_PRECIO': {
        const n = Math.floor(promo.valor);
        return n >= 2 ? `${n}x${n - 1} (1 gratis c/${n})` : `${promo.valor}`;
      }
      default:
        return `${promo.tipo} (${promo.valor})`;
    }
  }

  private toLocalDatetimeInput(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}
