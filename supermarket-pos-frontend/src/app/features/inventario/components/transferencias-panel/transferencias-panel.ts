import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { AuthSession } from '../../../../core/services/auth-session';
import { ConfirmDialog } from '../../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../../shared/ui/http-error-message';
import { BodegaApi } from '../../../administracion/bodegas/bodega-api';
import { SucursalApi } from '../../../administracion/sucursales/sucursal-api';
import {
  ProductSearchPicker,
  SelectedProductSummary,
} from '../../../compras/components/product-search-picker/product-search-picker';
import { TransferenciaApi } from './transferencia-api';
import { TransferenciaInventario } from './transferencia.model';

interface WarehouseOption {
  id: number;
  label: string;
}

interface TransferLineDraft {
  rowId: number;
  productoId: number | null;
  selectedProduct: SelectedProductSummary | null;
  cantidadSolicitada: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ConfirmDialog, ProductSearchPicker],
  selector: 'app-transferencias-panel',
  styleUrl: './transferencias-panel.scss',
  templateUrl: './transferencias-panel.html',
})
export class TransferenciasPanel implements OnInit {
  private readonly api = inject(TransferenciaApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  @Input() defaultOriginWarehouseId: number | null = null;
  @Output() stockChanged = new EventEmitter<void>();

  protected readonly items = signal<TransferenciaInventario[]>([]);
  protected readonly warehouses = signal<WarehouseOption[]>([]);
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly creating = signal(false);
  protected readonly detail = signal<TransferenciaInventario | null>(null);
  protected readonly cancelTarget = signal<TransferenciaInventario | null>(null);

  protected originWarehouseId: number | null = null;
  protected destWarehouseId: number | null = null;
  protected observacion = '';
  protected dispatchImmediately = true;
  protected lines: TransferLineDraft[] = [];
  private nextRowId = 1;

  ngOnInit(): void {
    this.load(0);
    this.loadAllCompanyWarehouses();
  }

  protected load(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listar(targetPage, 15)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.items.set(res.content);
          this.page.set(res.number);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las transferencias.'));
        },
      });
  }

  protected openCreate(): void {
    this.detail.set(null);
    this.error.set('');
    this.notice.set('');
    const list = this.warehouses();
    this.originWarehouseId = this.defaultOriginWarehouseId ?? list[0]?.id ?? null;
    this.destWarehouseId = list.find((w) => w.id !== this.originWarehouseId)?.id ?? null;
    this.observacion = '';
    this.dispatchImmediately = true;
    this.lines = [this.blankLine()];
    this.creating.set(true);
  }

  protected closeCreate(): void {
    if (this.saving()) return;
    this.creating.set(false);
    this.error.set('');
  }

  protected addLine(): void {
    this.lines = [...this.lines, this.blankLine()];
  }

  protected removeLine(rowId: number): void {
    if (this.lines.length <= 1) return;
    this.lines = this.lines.filter((l) => l.rowId !== rowId);
  }

  protected onSelectProduct(line: TransferLineDraft, product: SelectedProductSummary | null): void {
    line.selectedProduct = product;
    line.productoId = product?.id ?? null;
  }

  protected submitCreate(): void {
    if (this.saving()) return;
    if (!this.originWarehouseId || !this.destWarehouseId) {
      this.error.set('Selecciona bodega de origen y bodega de destino.');
      return;
    }
    if (Number(this.originWarehouseId) === Number(this.destWarehouseId)) {
      this.error.set('La bodega de origen y destino deben ser diferentes.');
      return;
    }
    const validLines = this.lines.filter((l) => l.productoId && Number(l.cantidadSolicitada) > 0);
    if (!validLines.length) {
      this.error.set('Agrega al menos un producto con cantidad mayor que cero.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const payload = {
      bodegaOrigenId: Number(this.originWarehouseId),
      bodegaDestinoId: Number(this.destWarehouseId),
      observacion: this.observacion.trim() || null,
      lineas: validLines.map((l) => ({
        productoId: Number(l.productoId),
        cantidadSolicitada: Number(l.cantidadSolicitada),
      })),
    };

    const req$ = this.dispatchImmediately
      ? this.api.registrar(payload).pipe(switchMap((draft) => this.api.despachar(draft.id)))
      : this.api.registrar(payload);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.creating.set(false);
        this.notice.set(
          saved.estado === 'EN_TRANSITO'
            ? `Transferencia #${saved.id} despachada (EN_TRANSITO). Stock descontado de ${saved.bodegaOrigenCodigo}.`
            : `Borrador de transferencia #${saved.id} registrado.`,
        );
        this.load(0);
        if (saved.estado === 'EN_TRANSITO') {
          this.stockChanged.emit();
        }
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible registrar la transferencia.'));
      },
    });
  }

  protected dispatchTransfer(item: TransferenciaInventario): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .despachar(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.notice.set(`Transferencia #${updated.id} despachada. Mercancía EN_TRANSITO hacia ${updated.bodegaDestinoCodigo}.`);
          if (this.detail()?.id === updated.id) this.detail.set(updated);
          this.load(this.page());
          this.stockChanged.emit();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible despachar la transferencia.'));
        },
      });
  }

  protected receiveTransfer(item: TransferenciaInventario): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .recibir(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.notice.set(`Transferencia #${updated.id} recibida en ${updated.bodegaDestinoCodigo}. Existencias y lotes actualizados.`);
          if (this.detail()?.id === updated.id) this.detail.set(updated);
          this.load(this.page());
          this.stockChanged.emit();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible recibir la transferencia.'));
        },
      });
  }

  protected confirmCancel(): void {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .cancelar(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.cancelTarget.set(null);
          this.notice.set(
            target.estado === 'EN_TRANSITO'
              ? `Transferencia #${updated.id} cancelada y mercancía devuelta a ${updated.bodegaOrigenCodigo}.`
              : `Borrador de transferencia #${updated.id} cancelado.`,
          );
          if (this.detail()?.id === updated.id) this.detail.set(updated);
          this.load(this.page());
          if (target.estado === 'EN_TRANSITO') {
            this.stockChanged.emit();
          }
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.cancelTarget.set(null);
          this.error.set(httpErrorMessage(err, 'No fue posible cancelar la transferencia.'));
        },
      });
  }

  private blankLine(): TransferLineDraft {
    return { rowId: this.nextRowId++, productoId: null, selectedProduct: null, cantidadSolicitada: 1 };
  }

  private loadAllCompanyWarehouses(): void {
    const empresaId = this.authSession.session()?.idUser;
    if (!empresaId || !Number.isInteger(empresaId) || empresaId <= 0) return;

    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(
        switchMap((page) => {
          const activeBranches = page.content.filter((b) => b.activo);
          if (!activeBranches.length) return of([] as WarehouseOption[]);
          return forkJoin(
            activeBranches.map((branch) =>
              this.bodegaApi.listarPorSucursal(branch.id).pipe(
                catchError(() => of([])),
                switchMap((bodegas) =>
                  of(
                    bodegas
                      .filter((w) => w.activo)
                      .map((w) => ({
                        id: w.id,
                        label: `${branch.codigo} · ${w.codigo} — ${w.nombre}`,
                      })),
                  ),
                ),
              ),
            ),
          ).pipe(switchMap((groups) => of(groups.flat())));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (all) => this.warehouses.set(all),
        error: () => {},
      });
  }
}
