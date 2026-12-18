import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { NumeracionApi } from './numeracion-api';
import { NumeracionForm } from './numeracion-form';
import {
  NUMERACION_DOCUMENT_TYPES,
  NumeracionDocumento,
  NumeracionDocumentoRequest,
} from './numeracion.model';

interface NumeracionTableRow extends NumeracionDocumento {
  sucursalDisplay: string;
  rangoDisplay: string;
  proximoDisplay: string;
  vigenciaDisplay: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, NumeracionForm],
  selector: 'app-numeracion-list',
  styleUrl: '../../catalogos/catalog-list.scss',
  templateUrl: './numeracion-list.html',
})
export class NumeracionList implements OnInit {
  private readonly api = inject(NumeracionApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly docTypes = NUMERACION_DOCUMENT_TYPES;
  protected readonly pageData = signal<PageResult<NumeracionDocumento>>({
    content: [],
    totalElements: 0,
    totalPages: 0,
    number: 0,
    size: 10,
  });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<NumeracionDocumento | null | undefined>(undefined);
  protected readonly details = signal<NumeracionDocumento | null>(null);
  protected readonly pendingStatus = signal<NumeracionDocumento | null>(null);
  protected readonly search = signal('');
  protected readonly typeFilter = signal('');
  protected readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  protected readonly tableRows = computed<NumeracionTableRow[]>(() =>
    this.pageData().content.map((n) => ({
      ...n,
      sucursalDisplay: `${n.sucursalCodigo} · ${n.sucursalNombre}`,
      rangoDisplay: n.numeroFinal ? `${n.numeroInicial} – ${n.numeroFinal}` : `${n.numeroInicial} – ∞`,
      proximoDisplay: `${n.prefijo || `${n.tipoDocumento}-`}${n.proximoConsecutivo}`,
      vigenciaDisplay:
        n.fechaInicioVigencia || n.fechaFinVigencia
          ? `${n.fechaInicioVigencia ?? '…'} a ${n.fechaFinVigencia ?? '…'}`
          : 'Sin vencimiento',
    })),
  );

  protected readonly columns: DataTableColumn[] = [
    { key: 'sucursalDisplay', label: 'Sucursal' },
    { key: 'tipoDocumento', label: 'Tipo' },
    { key: 'prefijo', label: 'Prefijo' },
    { key: 'rangoDisplay', label: 'Rango autorizado' },
    { key: 'proximoDisplay', label: 'Próximo' },
    { key: 'vigenciaDisplay', label: 'Vigencia' },
    { key: 'activo', label: 'Estado', kind: 'status' },
  ];

  protected readonly actions: DataTableAction[] = [
    { id: 'view', label: 'Ver detalle' },
    { id: 'edit', label: 'Editar' },
    { id: 'status', label: 'Inactivar / activar' },
  ];

  ngOnInit(): void {
    this.load(0, 10);
  }

  protected load(page = this.pageData().number, size = this.pageData().size): void {
    const mode = this.statusFilter();
    const activo = mode === 'ALL' ? null : mode === 'ACTIVE';

    this.loading.set(true);
    this.error.set('');
    this.api
      .listar({
        tipoDocumento: this.typeFilter() || null,
        activo,
        q: this.search(),
        page,
        size,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.pageData.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudieron cargar las numeraciones.'));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onTypeFilterChange(event: Event): void {
    this.typeFilter.set((event.target as HTMLSelectElement).value);
    this.load(0, this.pageData().size);
  }

  protected onStatusFilterChange(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as 'ALL' | 'ACTIVE' | 'INACTIVE');
    this.load(0, this.pageData().size);
  }

  protected onPageChange(event: { page: number; size: number }): void {
    this.load(event.page, event.size);
  }

  protected openCreate(): void {
    this.notice.set('');
    this.error.set('');
    this.details.set(null);
    this.editing.set(null);
  }

  protected onAction(event: { action: string; row: object }): void {
    const row = event.row as NumeracionDocumento;
    this.notice.set('');
    if (event.action === 'view') {
      this.loadDetails(row.id);
    } else if (event.action === 'edit') {
      this.error.set('');
      this.details.set(null);
      this.editing.set(row);
    } else if (event.action === 'status') {
      this.pendingStatus.set(row);
    }
  }

  protected save(request: NumeracionDocumentoRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const current = this.editing();
    const req$ = current ? this.api.actualizar(current.id, request) : this.api.crear(request);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.notice.set(
          current
            ? `Numeración ${saved.tipoDocumento} (${saved.prefijo || 'sin prefijo'}) actualizada.`
            : `Numeración ${saved.tipoDocumento} (${saved.prefijo || 'sin prefijo'}) creada.`,
        );
        this.load(current ? this.pageData().number : 0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo guardar la numeración.'));
      },
    });
  }

  protected confirmChangeStatus(): void {
    const row = this.pendingStatus();
    if (!row || this.saving()) return;

    this.saving.set(true);
    this.error.set('');
    this.api
      .cambiarEstado(row.id, !row.activo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.notice.set(
            updated.activo
              ? `Numeración ${updated.tipoDocumento} (${updated.prefijo}) activada.`
              : `Numeración ${updated.tipoDocumento} (${updated.prefijo}) inactivada.`,
          );
          if (this.details()?.id === updated.id) {
            this.details.set(updated);
          }
          this.load();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado de la numeración.'));
        },
      });
  }

  private loadDetails(id: number): void {
    this.loading.set(true);
    this.details.set(null);
    this.api
      .consultar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          this.details.set(record);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle de la numeración.'));
          this.loading.set(false);
        },
      });
  }
}
