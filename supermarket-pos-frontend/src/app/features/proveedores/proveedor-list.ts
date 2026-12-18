import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import {
  ProductSearchPicker,
  SelectedProductSummary,
} from '../compras/components/product-search-picker/product-search-picker';
import { ProveedorApi } from './proveedor-api';
import { HomologacionXml, Proveedor } from './proveedor.model';

@Component({
  selector: 'app-proveedor-list',
  imports: [DatePipe, FormsModule, ConfirmDialog, ProductSearchPicker],
  templateUrl: './proveedor-list.html',
  styleUrl: './proveedor-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProveedorList implements OnInit {
  private readonly api = inject(ProveedorApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<Proveedor[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly q = signal('');
  protected readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  // Create / Edit modal
  protected readonly formOpen = signal(false);
  protected editingId: number | null = null;
  protected tipoDocumento = 'NIT';
  protected numeroDocumento = '';
  protected razonSocial = '';
  protected nombreComercial = '';
  protected contacto = '';
  protected correo = '';
  protected telefono = '';
  protected direccion = '';
  protected plazoPagoDias = 30;
  protected activo = true;

  // Toggle status confirm
  protected readonly toggleTarget = signal<Proveedor | null>(null);

  // Full-page Homologaciones XML workspace
  protected readonly homologacionesTarget = signal<Proveedor | null>(null);
  protected readonly homologaciones = signal<HomologacionXml[]>([]);
  protected readonly loadingHomologaciones = signal(false);
  protected readonly homologacionSearch = signal('');
  protected readonly deleteAliasTarget = signal<HomologacionXml | null>(null);
  protected assocProduct: SelectedProductSummary | null = null;
  protected assocCodigoExterno = '';
  protected assocDescripcionXml = '';
  protected assocCostoReferencia: number | null = null;

  ngOnInit(): void {
    this.load(0);
  }

  protected load(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    const mode = this.statusFilter();
    const activo = mode === 'ALL' ? null : mode === 'ACTIVE';

    this.api
      .listar({ q: this.q(), activo, page: targetPage, size: 15 })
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
          this.error.set(httpErrorMessage(err, 'No fue posible consultar los proveedores.'));
        },
      });
  }

  protected openCreate(): void {
    this.editingId = null;
    this.tipoDocumento = 'NIT';
    this.numeroDocumento = '';
    this.razonSocial = '';
    this.nombreComercial = '';
    this.contacto = '';
    this.correo = '';
    this.telefono = '';
    this.direccion = '';
    this.plazoPagoDias = 30;
    this.activo = true;
    this.error.set('');
    this.formOpen.set(true);
  }

  protected openEdit(item: Proveedor): void {
    this.editingId = item.id;
    this.tipoDocumento = item.tipoDocumento || 'NIT';
    this.numeroDocumento = item.numeroDocumento || '';
    this.razonSocial = item.razonSocial;
    this.nombreComercial = item.nombreComercial || '';
    this.contacto = item.contacto || '';
    this.correo = item.correo || '';
    this.telefono = item.telefono || '';
    this.direccion = item.direccion || '';
    this.plazoPagoDias = item.plazoPagoDias ?? 0;
    this.activo = item.activo;
    this.error.set('');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
  }

  protected submitForm(): void {
    if (!this.razonSocial.trim()) {
      this.error.set('La razón social es obligatoria.');
      return;
    }
    this.saving.set(true);
    this.error.set('');

    const payload = {
      tipoDocumento: this.tipoDocumento || 'NIT',
      numeroDocumento: this.numeroDocumento.trim() || null,
      razonSocial: this.razonSocial.trim(),
      nombreComercial: this.nombreComercial.trim() || null,
      contacto: this.contacto.trim() || null,
      correo: this.correo.trim() || null,
      telefono: this.telefono.trim() || null,
      direccion: this.direccion.trim() || null,
      plazoPagoDias: Math.max(0, Number(this.plazoPagoDias) || 0),
      activo: this.activo,
    };

    const req$ = this.editingId ? this.api.actualizar(this.editingId, payload) : this.api.crear(payload);
    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.notice.set(`Proveedor “${saved.razonSocial}” guardado correctamente.`);
        this.load(this.page());
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible guardar el proveedor.'));
      },
    });
  }

  protected requestToggle(item: Proveedor): void {
    this.toggleTarget.set(item);
  }

  protected confirmToggle(): void {
    const target = this.toggleTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.api
      .cambiarEstado(target.id, !target.activo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.toggleTarget.set(null);
          this.notice.set(`Proveedor “${updated.razonSocial}” ${updated.activo ? 'activado' : 'inactivado'}.`);
          this.load(this.page());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.toggleTarget.set(null);
          this.error.set(httpErrorMessage(err, 'No fue posible cambiar el estado del proveedor.'));
        },
      });
  }

  protected openHomologaciones(item: Proveedor): void {
    this.homologacionesTarget.set(item);
    this.homologacionSearch.set('');
    this.assocProduct = null;
    this.assocCodigoExterno = '';
    this.assocDescripcionXml = '';
    this.assocCostoReferencia = null;
    this.error.set('');
    this.notice.set('');
    this.loadHomologaciones();
  }

  protected closeHomologaciones(): void {
    if (this.saving()) return;
    this.homologacionesTarget.set(null);
    this.homologaciones.set([]);
    this.error.set('');
  }

  protected loadHomologaciones(): void {
    const target = this.homologacionesTarget();
    if (!target) return;
    this.loadingHomologaciones.set(true);
    this.error.set('');
    this.api
      .listarHomologacionesXml(target.id, this.homologacionSearch())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.homologaciones.set(rows);
          this.loadingHomologaciones.set(false);
        },
        error: (err: unknown) => {
          this.loadingHomologaciones.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las homologaciones XML del proveedor.'));
        },
      });
  }

  protected submitHomologacion(): void {
    const target = this.homologacionesTarget();
    if (!target || !this.assocProduct) {
      this.error.set('Selecciona un producto de tu catálogo.');
      return;
    }
    const codigo = this.assocCodigoExterno.trim();
    const descXml = this.assocDescripcionXml.trim();
    if (!codigo && !descXml) {
      this.error.set('Indica al menos el código externo o la descripción XML del proveedor.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .aprenderHomologacionesXml(target.id, [
        {
          productoId: this.assocProduct.id,
          presentacionId: null,
          codigoExterno: codigo || null,
          descripcionXml: descXml || null,
          ultimoCosto: this.assocCostoReferencia !== null ? Number(this.assocCostoReferencia) : null,
        },
      ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.assocProduct = null;
          this.assocCodigoExterno = '';
          this.assocDescripcionXml = '';
          this.assocCostoReferencia = null;
          this.notice.set('Homologación XML guardada correctamente.');
          this.loadHomologaciones();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible guardar la homologación XML.'));
        },
      });
  }

  protected confirmDeleteAlias(): void {
    const prov = this.homologacionesTarget();
    const alias = this.deleteAliasTarget();
    if (!prov || !alias || this.saving()) return;
    this.saving.set(true);
    this.api
      .eliminarHomologacionXml(prov.id, alias.idAlias)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.deleteAliasTarget.set(null);
          this.notice.set('Homologación eliminada.');
          this.loadHomologaciones();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.deleteAliasTarget.set(null);
          this.error.set(httpErrorMessage(err, 'No fue posible eliminar la homologación.'));
        },
      });
  }

  protected money(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    return `$ ${Math.round(num).toLocaleString('es-CO')}`;
  }
}
