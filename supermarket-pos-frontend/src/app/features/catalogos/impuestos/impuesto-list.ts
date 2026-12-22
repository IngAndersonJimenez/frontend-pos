import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { ImpuestoApi } from './impuesto-api';
import { Impuesto, ImpuestoRequest } from './impuesto.model';
import { ImpuestoForm } from './impuesto-form';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, ImpuestoForm], selector: 'app-impuestos-list', styleUrl: '../catalog-list.scss', templateUrl: './impuesto-list.html' })
export class ImpuestoList implements OnInit {
  private readonly api = inject(ImpuestoApi);
  protected readonly pageData = signal<PageResult<Impuesto>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  protected readonly loading = signal(false); protected readonly saving = signal(false); protected readonly error = signal(''); protected readonly notice = signal('');
  protected readonly editing = signal<Impuesto | null | undefined>(undefined); protected readonly pendingStatus = signal<Impuesto | null>(null); protected readonly search = signal('');
  protected readonly columns: DataTableColumn[] = [{ key: 'codigo', label: 'Código' }, { key: 'descripcion', label: 'Descripción' }, { key: 'tarifaLabel', label: 'Tarifa / Valor' }, { key: 'tipo', label: 'Tipo' }, { key: 'activo', label: 'Estado', kind: 'status' }];
  protected readonly actions: DataTableAction[] = [{ id: 'view', label: 'Ver detalle' }, { id: 'edit', label: 'Editar' }, { id: 'status', label: 'Inactivar / activar' }];
  protected readonly details = signal<Impuesto | null>(null); protected readonly detailLoading = signal(false);
  ngOnInit(): void { this.load(0, 10); }
  protected get visibleRows(): (Impuesto & { tarifaLabel: string })[] {
    const term = this.search().toLocaleLowerCase();
    return this.pageData().content
      .filter((item) => `${item.codigo} ${item.descripcion} ${item.tipo} ${item.id}`.toLocaleLowerCase().includes(term))
      .map((item) => ({
        ...item,
        tarifaLabel: item.tipo === 'PORCENTAJE' ? `${Number(item.porcentaje)}%` : `$ ${Number(item.porcentaje).toLocaleString('es-CO')}`,
      }));
  }
  protected load(page = this.pageData().number, size = this.pageData().size): void { this.loading.set(true); this.error.set(''); this.api.listar(page, size).subscribe({ next: (data) => { this.pageData.set(data); this.loading.set(false); }, error: (err: unknown) => { this.error.set(httpErrorMessage(err, 'No se pudieron cargar los impuestos.')); this.loading.set(false); } }); }
  protected onPageChange(event: { page: number; size: number }): void { this.load(event.page, event.size); }
  protected openCreate(): void { this.notice.set(''); this.editing.set(null); }
  protected onAction(event: { action: string; row: object }): void { const row = event.row as Impuesto; if (event.action === 'view') this.loadDetails(row.id); if (event.action === 'edit') { this.notice.set(''); this.editing.set(row); } if (event.action === 'status') this.pendingStatus.set(row); }
  private loadDetails(id: number): void { this.detailLoading.set(true); this.details.set(null); this.api.consultar(id).subscribe({ next: (record) => { this.details.set(record); this.detailLoading.set(false); }, error: (err: unknown) => { this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle del impuesto.')); this.detailLoading.set(false); } }); }
  protected save(request: ImpuestoRequest): void { if (this.saving()) return; this.saving.set(true); this.error.set(''); const current = this.editing(); (current ? this.api.actualizar(current.id, request) : this.api.crear(request)).subscribe({ next: () => { this.saving.set(false); this.editing.set(undefined); this.notice.set(current ? 'Impuesto actualizado.' : 'Impuesto creado.'); this.load(current ? this.pageData().number : 0); }, error: (err: unknown) => { this.saving.set(false); this.error.set(httpErrorMessage(err, 'No se pudo guardar el impuesto.')); } }); }
  protected changeStatus(): void { const row = this.pendingStatus(); if (!row || this.saving()) return; this.saving.set(true); this.api.cambiarEstado(row.id, !row.activo).subscribe({ next: () => { this.saving.set(false); this.pendingStatus.set(null); this.notice.set(row.activo ? 'Impuesto inactivado.' : 'Impuesto activado.'); this.load(); }, error: (err: unknown) => { this.saving.set(false); this.pendingStatus.set(null); this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado del impuesto.')); } }); }
}
