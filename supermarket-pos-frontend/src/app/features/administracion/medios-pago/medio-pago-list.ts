import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { MedioPagoApi } from './medio-pago-api';
import { MedioPagoForm } from './medio-pago-form';
import { MedioPago, MedioPagoRequest } from './medio-pago.model';

interface MedioPagoTableRow extends MedioPago {
  referenciaLabel: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, MedioPagoForm],
  selector: 'app-medio-pago-list',
  styleUrl: '../../catalogos/catalog-list.scss',
  templateUrl: './medio-pago-list.html',
})
export class MedioPagoList implements OnInit {
  private readonly api = inject(MedioPagoApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageData = signal<PageResult<MedioPago>>({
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
  protected readonly editing = signal<MedioPago | null | undefined>(undefined);
  protected readonly details = signal<MedioPago | null>(null);
  protected readonly pendingStatus = signal<MedioPago | null>(null);
  protected readonly search = signal('');
  protected readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  protected readonly tableRows = computed<MedioPagoTableRow[]>(() =>
    this.pageData().content.map((item) => ({
      ...item,
      referenciaLabel: item.requiereReferencia ? 'Sí (obligatoria)' : 'No',
    })),
  );

  protected readonly columns: DataTableColumn[] = [
    { key: 'id', label: 'ID' },
    { key: 'codigo', label: 'Código' },
    { key: 'descripcion', label: 'Descripción' },
    { key: 'referenciaLabel', label: 'Requiere referencia' },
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
      .listar({ q: this.search(), activo, page, size })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.pageData.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudieron cargar los medios de pago.'));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onStatusFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'ALL' | 'ACTIVE' | 'INACTIVE';
    this.statusFilter.set(value);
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
    const medio = event.row as MedioPago;
    this.notice.set('');
    if (event.action === 'view') {
      this.loadDetails(medio.id);
    } else if (event.action === 'edit') {
      this.error.set('');
      this.details.set(null);
      this.editing.set(medio);
    } else if (event.action === 'status') {
      this.pendingStatus.set(medio);
    }
  }

  protected save(request: MedioPagoRequest): void {
    if (this.saving()) {
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const current = this.editing();
    const operation = current ? this.api.actualizar(current.id, request) : this.api.crear(request);

    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.notice.set(
          current
            ? `Medio de pago “${saved.descripcion}” actualizado correctamente.`
            : `Medio de pago “${saved.descripcion}” creado correctamente.`,
        );
        this.load(current ? this.pageData().number : 0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo guardar el medio de pago.'));
      },
    });
  }

  protected confirmChangeStatus(): void {
    const row = this.pendingStatus();
    if (!row || this.saving()) {
      return;
    }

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
              ? `Medio de pago “${updated.descripcion}” activado.`
              : `Medio de pago “${updated.descripcion}” inactivado.`,
          );
          if (this.details()?.id === updated.id) {
            this.details.set(updated);
          }
          this.load();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado del medio de pago.'));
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
        next: (medio) => {
          this.details.set(medio);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle del medio de pago.'));
          this.loading.set(false);
        },
      });
  }
}
