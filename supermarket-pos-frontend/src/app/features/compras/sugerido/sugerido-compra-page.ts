import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthSession } from '../../../core/services/auth-session';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { BodegaApi } from '../../administracion/bodegas/bodega-api';
import { Bodega } from '../../administracion/bodegas/bodega.model';
import { SucursalApi } from '../../administracion/sucursales/sucursal-api';
import { ProveedorApi } from '../../proveedores/proveedor-api';
import { Proveedor } from '../../proveedores/proveedor.model';
import { OrdenCompraApi } from '../ordenes/orden-compra-api';
import { SugeridoCompraApi } from './sugerido-compra-api';
import {
  ClaseAbc,
  ConfianzaForecast,
  PrioridadSugerido,
  SugeridoCompraItem,
  SugeridoCompraResponse,
} from './sugerido-compra.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink],
  selector: 'app-sugerido-compra-page',
  styleUrl: './sugerido-compra-page.scss',
  templateUrl: './sugerido-compra-page.html',
})
export class SugeridoCompraPage implements OnInit {
  private readonly api = inject(SugeridoCompraApi);
  private readonly ordenCompraApi = inject(OrdenCompraApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly proveedorApi = inject(ProveedorApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly bodegas = signal<Bodega[]>([]);
  protected readonly proveedores = signal<Proveedor[]>([]);
  protected readonly resultado = signal<SugeridoCompraResponse | null>(null);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // Filters
  protected bodegaId: number | null = null;
  protected proveedorId: number | null = null;
  protected mesesHistorial = 6;
  protected diasCobertura = 30;
  protected nivelServicioZ = 1.645;
  protected claseAbc: ClaseAbc | '' = '';
  protected soloReponer = true;
  protected prioridad: PrioridadSugerido | '' = '';
  protected q = '';

  // Selection map: productoId -> selected item
  protected readonly selectedIds = signal<Set<number>>(new Set());

  protected readonly selectableItems = computed(() =>
    (this.resultado()?.items ?? []).filter(
      (i) => i.cantidadSugeridaPresentacion > 0 && i.proveedorId !== null,
    ),
  );

  protected readonly selectedItems = computed(() => {
    const ids = this.selectedIds();
    return (this.resultado()?.items ?? []).filter(
      (i) => ids.has(i.productoId) && i.cantidadSugeridaPresentacion > 0 && i.proveedorId !== null,
    );
  });

  protected readonly selectedTotal = computed(() =>
    this.selectedItems().reduce((sum, i) => sum + i.costoTotalEstimado, 0),
  );

  protected readonly allSelected = computed(() => {
    const selectable = this.selectableItems();
    const ids = this.selectedIds();
    return selectable.length > 0 && selectable.every((i) => ids.has(i.productoId));
  });

  ngOnInit(): void {
    this.cargarCatalogos();
  }

  protected cargarCatalogos(): void {
    const empresaId = this.authSession.session()?.idUser ?? 1;
    this.proveedorApi
      .listar({ page: 0, size: 200, activo: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.proveedores.set(res.content),
        error: () => {},
      });

    this.sucursalApi
      .listar(0, 100, '', empresaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const activas = res.content.filter((s) => s.activo);
          if (!activas.length) return;
          this.bodegaApi
            .listarPorSucursal(activas[0].id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (bodegas) => {
                const list = bodegas.filter((b) => b.activo);
                this.bodegas.set(list);
                if (list.length > 0 && !this.bodegaId) {
                  this.bodegaId = list[0].id;
                  this.calcular();
                }
              },
              error: (err) => this.error.set(httpErrorMessage(err, 'No fue posible cargar las bodegas.')),
            });
        },
        error: (err) => this.error.set(httpErrorMessage(err, 'No fue posible cargar las sucursales.')),
      });
  }

  protected calcular(): void {
    if (!this.bodegaId) {
      this.error.set('Selecciona una bodega para calcular el sugerido.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.notice.set('');
    this.selectedIds.set(new Set());

    this.api
      .calcular({
        bodegaId: this.bodegaId,
        proveedorId: this.proveedorId,
        mesesHistorial: this.mesesHistorial,
        diasCobertura: this.diasCobertura,
        nivelServicioZ: this.nivelServicioZ,
        claseAbc: this.claseAbc,
        soloReponer: this.soloReponer,
        prioridad: this.prioridad,
        q: this.q,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.resultado.set(res);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(httpErrorMessage(err, 'No fue posible calcular el sugerido de compras.'));
          this.loading.set(false);
        },
      });
  }

  protected toggleSelectAll(): void {
    if (this.allSelected()) {
      this.selectedIds.set(new Set());
    } else {
      this.selectedIds.set(new Set(this.selectableItems().map((i) => i.productoId)));
    }
  }

  protected toggleItem(item: SugeridoCompraItem): void {
    if (item.cantidadSugeridaPresentacion <= 0 || item.proveedorId === null) return;
    const next = new Set(this.selectedIds());
    if (next.has(item.productoId)) {
      next.delete(item.productoId);
    } else {
      next.add(item.productoId);
    }
    this.selectedIds.set(next);
  }

  protected seleccionarPorProveedor(proveedorId: number | null): void {
    if (proveedorId === null) return;
    const next = new Set(
      this.selectableItems()
        .filter((i) => i.proveedorId === proveedorId)
        .map((i) => i.productoId),
    );
    this.selectedIds.set(next);
  }

  protected crearBorradores(): void {
    const seleccion = this.selectedItems();
    if (!this.bodegaId || seleccion.length === 0) return;

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');

    this.api
      .crearBorradores({
        bodegaId: this.bodegaId,
        lineas: seleccion.map((i) => ({
          productoId: i.productoId,
          proveedorId: i.proveedorId!,
          presentacionId: i.presentacionId,
          cantidadPresentacion: i.cantidadSugeridaPresentacion,
          costoUnitarioPresentacion: i.costoReferenciaUnitario,
        })),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.selectedIds.set(new Set());
          this.notice.set(
            `Se crearon ${res.totalBorradoresCreados} borrador(es) de compra agrupados por proveedor. Puedes revisarlos en Compras.`,
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible crear los borradores de compra.'));
        },
      });
  }

  protected crearOrdenes(): void {
    const seleccion = this.selectedItems();
    if (!this.bodegaId || seleccion.length === 0) return;

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');

    this.ordenCompraApi
      .crearDesdeSugerido({
        bodegaId: this.bodegaId,
        lineas: seleccion.map((i) => ({
          productoId: i.productoId,
          proveedorId: i.proveedorId!,
          presentacionId: i.presentacionId,
          cantidadPresentacion: i.cantidadSugeridaPresentacion,
          costoUnitarioPresentacion: i.costoReferenciaUnitario,
        })),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.selectedIds.set(new Set());
          this.notice.set(
            `Se crearon ${res.totalOrdenesCreadas} orden(es) de compra agrupadas por proveedor. Puedes aprobarlas en Órdenes de compra.`,
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible crear las órdenes de compra.'));
        },
      });
  }

  protected prioridadLabel(p: PrioridadSugerido): string {
    switch (p) {
      case 'CRITICO':
        return 'Crítico';
      case 'POR_AGOTAR':
        return 'Por agotar';
      case 'SOBRESTOCK':
        return 'Sobrestock';
      default:
        return 'OK';
    }
  }

  protected confianzaLabel(c: ConfianzaForecast): string {
    switch (c) {
      case 'ALTA':
        return 'Alta';
      case 'MEDIA':
        return 'Media';
      case 'BAJA':
        return 'Baja';
      default:
        return 'Sin historial';
    }
  }
}
